"""EMKA analysis service: stateless and internal, called by Django's worker."""
import logging

from fastapi import Depends, FastAPI

import hosted
import ollama
from auth import require_service
from schemas import OperatorAnalysis, Problem, ProblemForTechnician, TechnicianAnalysis

LANGUAGES = {"ar": "Arabic", "en": "English", "fr": "French"}

app = FastAPI(title="EMKA analysis service")
logger = logging.getLogger("uvicorn.error")


def ask(system, prompt, answer):
    """The hosted model when there is a key, else (or when it cannot answer) the local one."""
    if hosted.API_KEY:
        try:
            return hosted.ask(system, prompt, answer)
        except hosted.HostedError as error:
            logger.error("Hosted model failed, trying Ollama: %s", error)
    return ollama.ask(system, prompt, answer)


def _system(audience: str, language: str) -> str:
    return (
        f"You are an industrial maintenance expert writing for a machine {audience}. "
        f"Write every text value in {LANGUAGES[language]} only, without mixing languages. "
        "Use the correct trade terms of that language. Be concrete and concise. "
        "Do not invent facts about the machine that were not reported; say what must be checked instead. "
        "Give no tolerance, torque or pressure value that was not reported: refer to the manufacturer's manual. "
        "Safety comes first: never advise testing a hydraulic circuit with compressed air, looking for a leak by hand, "
        "bypassing a guard or safety device, or working on a machine that is not isolated and depressurised.")


def _describe(problem: Problem) -> str:
    return (
        f"Machine: {problem.machine_name} (type: {problem.machine_type})\n"
        f"Problem reported by the operator:\n{problem.description}\n")


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/analyze/operator", response_model=OperatorAnalysis, dependencies=[Depends(require_service)])
def analyze_for_operator(problem: Problem):
    prompt = _describe(problem) + (
        "\nThe operator may only: press the normal or emergency stop, keep people away, observe from outside the guards, "
        "read the displayed values and alarms, and call maintenance. They must not touch valves, pressure, electrical "
        "cabinets, belts or any part, nor refill, clean, purge, adjust, jog, reset or restart the machine.\n"
        "Give: a short analysis of what the symptoms mean; 3 to 5 numbered actions for the operator, one per line, "
        "in the order to do them; an estimated repair time (a short duration only); 2 to 4 likely causes, most likely "
        "first; the severity (high: danger to people, or production stopped; low: no effect on safety or production); "
        "and the tools the technician will need.")
    return ask(_system("OPERATOR", problem.language), prompt, OperatorAnalysis)


@app.post("/analyze/technician", response_model=TechnicianAnalysis, dependencies=[Depends(require_service)])
def analyze_for_technician(problem: ProblemForTechnician):
    prompt = _describe(problem) + (
        "\nInitial analysis given to the operator:\n"
        f"- Analysis: {problem.operator_analysis or 'none'}\n"
        f"- Recommendations: {problem.operator_recommendations or 'none'}\n"
        f"- Severity: {problem.operator_severity or 'unknown'}\n"
        "\nThe technician has already read this analysis: do not repeat it, go further.\n"
        "Give: a diagnosis (each likely cause on its own numbered line, with the test or measurement that confirms or excludes it, cheapest first); "
        "a numbered repair procedure, one step per line, from isolating the machine to the final test under load, naming "
        "the parts to inspect or replace and the acceptance check; and the safety precautions specific to this problem "
        "(energies to isolate, residual pressure or voltage, protective equipment), one per line.")
    return ask(_system("TECHNICIAN", problem.language), prompt, TechnicianAnalysis)
