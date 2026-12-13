#!/bin/sh
set -eu

chmod +x gradlew
log_file=/tmp/android-instrumented-gradle.log
attempt=1

while [ "$attempt" -le 3 ]; do
  if ./gradlew connectedDebugAndroidTest > "$log_file" 2>&1; then
    cat "$log_file"
    exit 0
  else
    status=$?
  fi

  cat "$log_file"
  if [ "$attempt" -eq 3 ] || ! grep -Eq 'status code 429|Too Many Requests' "$log_file"; then
    exit "$status"
  fi

  delay=$((attempt * 30))
  echo "Maven Central rate-limited the build; retrying in ${delay}s."
  sleep "$delay"
  attempt=$((attempt + 1))
done

exit 1
