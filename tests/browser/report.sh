#!/usr/bin/env bash
# Last step of a test-branch check: writes what the check saw into the run's summary page, and marks a miss.
# usage: report.sh "<check name>" "<job.status>" ; reads the check's output from /tmp/check.log
name=$1; status=$2; log=/tmp/check.log; out=${GITHUB_STEP_SUMMARY:-/dev/stdout}
lines=''; [ -f $log ] && lines=$(grep -v -E '^(IMG|PIC|SIZE) |404 \(File' $log | cut -c1-300)
miss=$(grep -E '^FAIL|^RESULT .* false\b|^RESULT never|^never started|PAGEERROR|Error:|Timeout [0-9]+ms' <<<"$lines" | head -20)
if [ "$status" = success ] && [ -z "$miss" ]; then mark='passed'
elif [ "$status" = success ]; then mark='passed, with lines to read'
else mark='MISSED'; fi
{
  echo "### $name: $mark"
  [ -f $log ] || echo 'The check itself never ran: see the setup steps in the log.'
  [ -n "$miss" ] && printf '\nTo read:\n```\n%s\n```\n' "$miss"
  printf '\n<details><summary>All it said</summary>\n\n```\n%s\n```\n</details>\n' "$(head -c 60000 <<<"$lines")"
} >> "$out"
[ "$mark" = passed ] || echo "::warning title=$name: $mark::$(head -1 <<<"${miss:-setup failed}" | cut -c1-200)"
exit 0
