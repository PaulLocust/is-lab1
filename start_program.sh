#!/bin/bash

echo "Проброс портов на helios..."
ssh -p 2222 -L 28800:localhost:28800  -L 28801:localhost:28801 -L 28802:localhost:28802 s409517@helios.cs.ifmo.ru