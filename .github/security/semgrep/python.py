"""Samples for python.yml. Lines after "ruleid" must be flagged, lines after "ok" must not. Never run."""
import ast
import json
import os
import pickle
import subprocess

import yaml


def bad(text, name):
    # ruleid: python-runs-text-as-code
    eval(text)
    # ruleid: python-runs-text-as-code
    exec(text)
    # ruleid: python-runs-text-as-code
    os.system("convert " + name)
    # ruleid: python-runs-text-as-code
    subprocess.run(f"convert {name}", shell=True)
    # ruleid: python-runs-text-as-code
    pickle.loads(text)
    # ruleid: python-runs-text-as-code
    yaml.load(text, Loader=yaml.Loader)


def good(text, name):
    # ok: python-runs-text-as-code
    json.loads(text)
    # ok: python-runs-text-as-code
    ast.literal_eval(text)
    # ok: python-runs-text-as-code
    yaml.safe_load(text)
    # ok: python-runs-text-as-code
    subprocess.run(["convert", "--", name], check=True)
