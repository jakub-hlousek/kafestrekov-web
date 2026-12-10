#!/bin/bash
cd /tmp/blend
for v in coffee matcha cream coffee_saucer cream_saucer empty; do
  for o in 2.5 7.5; do
    d=/tmp/seq/q${o%.5}_$v
    [ $(ls $d 2>/dev/null | wc -l) -ge 36 ] || ROT_OFF=$o /tmp/bpyenv/bin/python render.py -- $v 36 $d 640 24 >> /tmp/seq/log-q.txt 2>&1
  done
done
touch /tmp/seq/QDONE
