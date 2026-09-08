#!/bin/sh
# Pre-commit hook: block commits that contain raw secret values.
# Install by running: cp scripts/pre-commit-secrets.sh .git/hooks/pre-commit && chmod +x .git/hooks/pre-commit

# Patterns that should NEVER appear in committed code.
# These match assignment patterns like KEY="value" to avoid false positives on
# placeholder/example values.
FORBIDDEN_PATTERNS=(
  'SUPABASE_SERVICE_ROLE_KEY="ey[A-Za-z0-9]'
  'RAZORPAY_KEY_SECRET="[A-Za-z0-9]{10,}'
  'GROQ_API_KEY="gsk_[A-Za-z0-9]'
  'SESSION_SECRET="[A-Za-z0-9+/=]{20,}'
  'ADMIN_BOOTSTRAP_SECRET="[a-f0-9]{32,}'
)

STAGED=$(git diff --cached --name-only --diff-filter=ACM)
if [ -z "$STAGED" ]; then
  exit 0
fi

EXIT_CODE=0

for pattern in "${FORBIDDEN_PATTERNS[@]}"; do
  MATCHES=$(echo "$STAGED" | xargs grep -lEn "$pattern" 2>/dev/null)
  if [ -n "$MATCHES" ]; then
    echo ""
    echo "🚨 BLOCKED: Staged file(s) contain what looks like a real secret!"
    echo "   Pattern: $pattern"
    echo "   File(s): $MATCHES"
    echo ""
    echo "   Remove the secret from the file, then stage and commit again."
    echo "   Use environment variables on your hosting platform instead."
    echo ""
    EXIT_CODE=1
  fi
done

if [ $EXIT_CODE -ne 0 ]; then
  echo "Commit aborted. If this is a false positive, bypass with: git commit --no-verify"
fi

exit $EXIT_CODE
