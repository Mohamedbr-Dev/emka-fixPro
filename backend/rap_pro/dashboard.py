"""Maintenance indicators computed from problems, machines and piece requests.

Definitions, per calendar month and over all machines:
- failures: problems reported during the month
- MTTR: mean repair time of the problems resolved during the month (hours)
- downtime: time during which a machine had at least one unresolved problem
- availability: 1 - downtime / (machines x elapsed time)
- MTBF: running time / failures (hours)
"""
from collections import Counter, defaultdict
from datetime import timedelta

from django.db.models import F, Q
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from machines.models import Machine
from stock.models import PieceRequest

from .models import Probleme

MONTHS = 6
REPEATED_FAILURES = 3
REPEATED_FAILURES_DAYS = 30
AVAILABILITY_DROP_POINTS = 5
MAINTENANCE_INTERVAL_DAYS = 90
CLOSED = ("resolu", "ferme")


def _hours(delta):
    return delta.total_seconds() / 3600


def _month_starts(now):
    """First instants of the last MONTHS months, oldest first, then of the next one."""
    start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    starts = [(start + timedelta(days=32)).replace(day=1), start]
    while len(starts) <= MONTHS:
        starts.append((starts[-1] - timedelta(days=1)).replace(day=1))
    return starts[::-1]


def _downtime(intervals, start, end):
    """Total time covered by the intervals within [start, end], overlaps counted once."""
    total, covered_until = timedelta(), start
    for begin, finish in sorted(intervals):
        begin, finish = max(begin, covered_until), min(finish, end)
        if finish > begin:
            total += finish - begin
            covered_until = finish
    return total


def _indicators(problems, intervals, machine_count, start, end):
    failures = sum(start <= p.dateSignalement < end for p in problems)
    repairs = [_hours(p.dateResolution - p.dateSignalement) for p in problems
               if p.dateResolution and start <= p.dateResolution < end]
    possible = machine_count * _hours(end - start)
    down = sum(_hours(_downtime(i, start, end)) for i in intervals.values())
    return {
        "failures": failures,
        "mttr": round(sum(repairs) / len(repairs), 1) if repairs else None,
        "mtbf": round((possible - down) / failures, 1) if failures else None,
        "availability": round(100 * (1 - down / possible), 1) if possible else None,
    }


def _alerts(problems, machines, current, previous, now):
    alerts = []
    since = now - timedelta(days=REPEATED_FAILURES_DAYS)
    recent = Counter(p.machine_id for p in problems if p.dateSignalement >= since)
    names = {m.id: m.nom for m in machines}
    for machine_id, count in recent.most_common():
        if count >= REPEATED_FAILURES:
            alerts.append({"kind": "repeated_failures", "machine": names[machine_id],
                           "count": count, "days": REPEATED_FAILURES_DAYS})

    if current["availability"] is not None and previous["availability"] is not None:
        drop = round(previous["availability"] - current["availability"], 1)
        if drop >= AVAILABILITY_DROP_POINTS:
            alerts.append({"kind": "availability_drop", "points": drop})

    for machine in machines:
        days = (now - machine.dateDerniereMaintenance).days
        if days >= MAINTENANCE_INTERVAL_DAYS:
            alerts.append({"kind": "maintenance_due", "machine": machine.nom, "days": days})
    return alerts


def build_dashboard(now):
    starts = _month_starts(now)
    window = starts[0]
    machines = list(Machine.objects.order_by("nom"))
    problems = list(
        Probleme.objects
        .filter(Q(dateSignalement__gte=window) | Q(dateResolution__gte=window) | Q(dateResolution__isnull=True))
        .order_by("dateSignalement")
        .only("machine_id", "status", "dateSignalement", "dateResolution"))
    approved = list(
        PieceRequest.objects
        .filter(status="approved", created_at__gte=starts[-3])
        .values_list("created_at", F("quantite") * F("piece__prxUnitaire")))

    intervals = defaultdict(list)
    for p in problems:
        if p.dateResolution or p.status not in CLOSED:  # closed without a date: unknown duration
            intervals[p.machine_id].append((p.dateSignalement, p.dateResolution or now))

    months = []
    for start, following in zip(starts, starts[1:]):
        values = _indicators(problems, intervals, len(machines), start, min(following, now))
        months.append({"month": start.strftime("%Y-%m"), **values})
    previous, current = months[-2], months[-1]

    def cost(start, end):
        return round(sum(value for created, value in approved if start <= created < end), 2)

    types = {m.id: m.type for m in machines}
    by_type = Counter(types[p.machine_id] for p in problems if p.dateSignalement >= window)
    return {
        "kpis": {
            **{name: {"value": current[name], "previous": previous[name]}
               for name in ("failures", "mttr", "mtbf", "availability")},
            "parts_cost": {"value": cost(starts[-2], now), "previous": cost(starts[-3], starts[-2])},
        },
        "months": months,
        "failures_by_type": [{"type": t, "count": n} for t, n in by_type.most_common()],
        "alerts": _alerts(problems, machines, current, previous, now),
    }


class DashboardView(APIView):
    def get(self, request):
        return Response(build_dashboard(timezone.now()))
