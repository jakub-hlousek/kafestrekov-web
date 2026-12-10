#!/bin/bash
cd /tmp/blend
for v in cream empty coffee_saucer cream_saucer; do
  [ $(ls /tmp/seq/$v 2>/dev/null | wc -l) -ge 36 ] || /tmp/bpyenv/bin/python render.py -- $v 36 /tmp/seq/$v 640 24 >> /tmp/seq/log-$v.txt 2>&1
done
[ $(ls /tmp/seq/drain 2>/dev/null | wc -l) -ge 16 ] || /tmp/bpyenv/bin/python render.py -- drain 16 /tmp/seq/drain 640 24 >> /tmp/seq/log-drain.txt 2>&1
touch /tmp/seq/ALLDONE
for v in coffee matcha cream empty coffee_saucer cream_saucer; do
  [ $(ls /tmp/seq/h_$v 2>/dev/null | wc -l) -ge 36 ] || ROT_OFF=5 /tmp/bpyenv/bin/python render.py -- $v 36 /tmp/seq/h_$v 640 24 >> /tmp/seq/log-h_$v.txt 2>&1
done
touch /tmp/seq/HALFDONE
