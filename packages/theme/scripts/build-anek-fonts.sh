#!/usr/bin/env bash
# Rebuilds packages/theme/src/fonts/anek-*.woff2 (FS-3, T-1): static cuts of
# Anek Latin and Anek Devanagari at width 88, weights 650 and 600, subset to
# the unicode-range in src/fonts.css, woff2, unhinted.
#
#   pip install fonttools brotli
#   bash packages/theme/scripts/build-anek-fonts.sh <dir with the two variable fonts>
#
# Sources (OFL): github.com/google/fonts ofl/aneklatin/AnekLatin[wdth,wght].ttf
# (sha256 ef7077abf2166add6ab6a64b4a4a4407859bf4f9e5b9058b51ac01ada136b295) and
# ofl/anekdevanagari/AnekDevanagari[wdth,wght].ttf
# (sha256 b88cf0ff5705599b2f16fce4ba9ce2029f76106dd24f0419976c417d89f20888).
set -euo pipefail
SRC=${1:?directory holding AnekLatin[wdth,wght].ttf and AnekDevanagari[wdth,wght].ttf}
OUT=$(cd "$(dirname "$0")/../src/fonts" && pwd)
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

LATIN='U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD'
DEVA='U+0900-097F,U+200C-200D,U+20B9,U+25CC'
LATIN_FEATURES='kern,mark,mkmk,ccmp,locl,liga,case,tnum,lnum'
DEVA_FEATURES='abvs,akhn,blwf,blws,ccmp,cjct,half,locl,nukt,pres,psts,rkrf,rphf,vatu,abvm,blwm,dist,kern,mark,mkmk,liga,rvrn'

for w in 650 600; do
  fonttools varLib.instancer -q "$SRC/AnekLatin[wdth,wght].ttf" wght=$w wdth=88 --static -o "$TMP/latin-$w.ttf"
  fonttools varLib.instancer -q "$SRC/AnekDevanagari[wdth,wght].ttf" wght=$w wdth=88 --static -o "$TMP/deva-$w.ttf"
  pyftsubset "$TMP/latin-$w.ttf" --unicodes="$LATIN" --layout-features="$LATIN_FEATURES" \
    --flavor=woff2 --no-hinting --desubroutinize --name-IDs='*' --output-file="$OUT/anek-latin-$w.woff2"
  pyftsubset "$TMP/deva-$w.ttf" --unicodes="$DEVA" --layout-features="$DEVA_FEATURES" \
    --flavor=woff2 --no-hinting --desubroutinize --name-IDs='*' --output-file="$OUT/anek-devanagari-$w.woff2"
done
ls -l "$OUT"/anek-*.woff2
