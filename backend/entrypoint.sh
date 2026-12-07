#!/bin/sh
set -e

echo "⏳ Waiting for PostgreSQL at $DB_HOST:$DB_PORT..."
until pg_isready -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER"; do
  sleep 1
done
echo "✅ PostgreSQL is ready."

# If a command was passed (e.g. celery worker), just run it: only the server
# migrates, two containers migrating at once crash each other.
if [ "$#" -gt 0 ]; then
  echo "🚀 Executing: $@"
  exec "$@"
fi

# Default: Django ASGI server
echo "📦 Running migrations..."
python manage.py migrate --noinput

echo "📁 Collecting static files..."
python manage.py collectstatic --noinput

echo "🚀 Starting Daphne ASGI server..."
exec daphne -b 0.0.0.0 -p 8000 backend.asgi:application
