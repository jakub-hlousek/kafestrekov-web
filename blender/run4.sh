#!/bin/bash
# Hustá sekvence pro omezený úhel (jako More Nutrition): -60° až +60° po 0,5°.
cd /tmp/blend
for v in ${@:-coffee}; do
  ANG0=-60 STEP=0.5 /tmp/bpyenv/bin/python render.py -- $v 241 /tmp/seq/a_$v 640 24 >> /tmp/seq/log-a.txt 2>&1
done
