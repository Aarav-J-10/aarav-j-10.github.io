#!/usr/bin/env bash
# slop-lint: fails the build if banned "vibe-coded" patterns or unverified claims appear.
# Usage: bash scripts/slop-lint.sh [dir]   (default: dist, falls back to src)
set -u
DIR="${1:-dist}"
[ -d "$DIR" ] || DIR="src"
FAIL=0
# In a build folder, compiled JavaScript is our src/ code (linted by the src run) bundled with
# libraries (three.js, model-viewer, Pagefind) whose own code trips word rules. Skip it there.
JS_INCLUDE="--include=*.js"
case "$DIR" in *dist*) JS_INCLUDE="--exclude=*.js" ;; esac
# Allowed: Arjun Bhandari's role description (facts.json) names LOIs as work he will do, not as
# LOIs the team has. Remove that one sentence from the text before the LOI check sees it.
strip_allowed () { sed -E 's/Negotiate MoUs, Letters of Intent \(LOIs\) and pilot collaborations\.//g' | grep -Ei -e "$CUR" || true; }
hit () { # $1 label, $2 regex (extended, case-insensitive)
  CUR="$2"
  local out
  out=$(grep -RInEi --include='*.html' --include='*.astro' --include='*.md' --include='*.mdx' --include='*.ts' $JS_INCLUDE --include='*.json' --include='*.css' -e "$2" "$DIR" 2>/dev/null | grep -v -e 'slop-lint' -e 'facts.json' | strip_allowed | head -20)
  if [ -n "$out" ]; then echo "✗ $1"; echo "$out" | sed 's/^/    /'; FAIL=1; fi
}

echo "slop-lint on $DIR"

# Words and phrases
hit "Banned word 'real'"          '\breal\b|\breally\b'
hit "Banned word 'quiet'"         '\bquiet(ly)?\b'
hit "Hype words"                  '\b(seamless(ly)?|unlock|empower(ing)?|revolutionar(y|ise|ize)|cutting[- ]edge|game[- ]changer|next[- ]gen|supercharge|elevate|leverag(e|ing)|synerg(y|ies)|world[- ]class|best[- ]in[- ]class)\b'
hit "SaaS clichés"                'get started for free|unlock your potential|trusted by|as seen (in|on)'
hit "Sparkles / emoji in UI"      '✨|🚀|🔥|💡|⭐|✅|👉|🎯|⚡'
hit "Arrow glyphs on buttons"     '(→|⟶|➜|➔|&rarr;)'
hit "Middle dots between words"   '[[:alpha:]] (·|&middot;|•) [[:alpha:]]'
hit "Instrument Serif or extra fonts" 'Instrument Serif|Playfair|Bricolage|Space Grotesk|Fraunces|DM Serif|Poppins|Montserrat'
hit "Numbered section labels"     '>(0[1-9])(\s*[/.—-]|<)'
hit "Pulsing dot animations"      'animation:[^;]*pulse|@keyframes\s+pulse'
hit "Cream / beige backgrounds"   '#(f5f0e[0-9a-f]|faf6ee|f7f3e9|fdf6e3|f5f5dc|fffdd0|f3efe6|efe9dd)'
hit "Dithering"                   'dither'
hit "Spinners"                    'class="[^"]*spinner|@keyframes\s+spin'
hit "Gradient text"               'background-clip:\s*text'
hit "Scroll fade-in libraries"    'aos\.js|data-aos|scrollreveal|animate-on-scroll|wow\.js'

# Unverified claims that must never ship
hit "Letters of intent / LOI"     '\bLOIs?\b|letters? of intent'
hit "Professors / validated by"   'validated by|professors? from'
hit "Patents"                     'patent(s|ed)? (filed|pending|granted)'
hit "Media coverage claims"       'media coverage|featured in'
hit "Follower counts"             'followers'
hit "Misnamed CREST"              'CREST Gold Award for Innovation|award for innovation'
hit "Conrad overclaim"            'Conrad[^<]{0,40}(finalist|winner|won)'
hit "GPS precision misuse"        '0\.6 ?m[^<]{0,30}(gps|precision|accuracy)'
hit "Deck overclaims"             'TRL ?6|GPS[- ]denied|court[- ]admissible|zero risk|truth api|\$100M|\b40x\b|72 hours|\$20,000'
hit "Benchmark claims"            'industry standard|surpass(es|ing)? industry|MIT SURF|MIT Aerospace Lab|DJI Research Labs|OpenAI \(2025\)'
hit "Casualty stats"              '500 ?(to|-|–) ?700 rescue|rescuers? (lost|die)'
hit "Example metrics from notes"  '83\.3 ?%|confusion matrix'
hit "Thrust / efficiency numbers" '\b(479\.5|680|880) ?g\b|g/W'
hit "Minors' private emails"      '(aaravjalan\.chess|arjunb6310|amanatparekh|mrveerp16|saurav@|siddhiranka|miamin|jankip14|kavjalan)@?'
hit "Phone numbers"               '\+91[ -]?[0-9]{5}'

if [ $FAIL -eq 0 ]; then echo "✓ slop-lint passed"; else echo; echo "slop-lint FAILED. Fix every item above."; fi
exit $FAIL
