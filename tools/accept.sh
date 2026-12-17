#!/usr/bin/env bash
# Acceptance checks. Usage: tools/accept.sh value|parser|suite [group...]|precision|all
set -uo pipefail
cd "$(dirname "$0")/.."
G=${GOC:-$(command -v goc || echo ../goc/bin/goc)} # the goc compiler: $GOC, on PATH, or a checkout beside this one
mkdir -p bin
fail=0
pkg() { for p in "$@"; do
	[ -d "$p" ] || { echo "missing package $p"; fail=1; continue; }
	out=$($G fmt -l "$p"); [ -z "$out" ] || { echo "not formatted: $out"; fail=1; }
	$G vet "$p" || fail=1
	$G test "$p" || fail=1
done; }
cli() { $G build -O 2 -o bin/jsonata ./cmd/jsonata || exit 1; }
what=${1:-all}; shift || true
case $what in
value) pkg ./value ;;
parser) pkg ./value ./parser; cli; node tools/check-ast.mjs bin/jsonata "$@" || fail=1 ;;
suite) cli; node tools/check-suite.mjs bin/jsonata "$@" || fail=1 ;;
precision) cli; node tools/check-precision.mjs bin/jsonata || fail=1 ;;
all) pkg ./value ./parser ./format ./regex ./moment ./htmlentity ./eval . ./errs ./server ./cmd/jsonata ./cmd/jsonatad; cli
	node tools/check-ast.mjs bin/jsonata || fail=1
	node tools/check-suite.mjs bin/jsonata || fail=1
	node tools/check-precision.mjs bin/jsonata || fail=1 ;;
*) echo "unknown check $what"; exit 2 ;;
esac
[ $fail = 0 ] && echo "ACCEPTED: $what" || { echo "REJECTED: $what"; exit 1; }
