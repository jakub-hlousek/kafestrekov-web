#!/bin/bash
# Přerenderuje jen hladinu (nové srdce) pro všechny snímky s kávou nebo matchou.
cd /tmp/blend
for v in coffee matcha coffee_saucer; do
  for p in ":0" "q2_:2.5" "h_:5" "q7_:7.5"; do
    pre=${p%%:*}; off=${p##*:}; d=/tmp/seq/L_${pre}$v
    [ $(ls $d 2>/dev/null | wc -l) -ge 36 ] || LIQ=1 ROT_OFF=$off /tmp/bpyenv/bin/python render.py -- $v 36 $d 640 24 >> /tmp/seq/log-L.txt 2>&1
  done
done
[ $(ls /tmp/seq/L_drain 2>/dev/null | wc -l) -ge 16 ] || LIQ=1 /tmp/bpyenv/bin/python render.py -- drain 16 /tmp/seq/L_drain 640 24 >> /tmp/seq/log-L.txt 2>&1
touch /tmp/seq/LDONE
