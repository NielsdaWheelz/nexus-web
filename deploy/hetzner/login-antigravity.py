#!/usr/bin/python3 -I
"""Open stock login in the installed socket service's sandbox on the owner's terminal."""

import hashlib
import os
import subprocess
import sys
from pathlib import Path

if not sys.stdin.isatty():
    sys.exit("login needs an interactive terminal (ssh -t)")

binary = Path("/opt/nexus-antigravity/agy")
with binary.open("rb") as source:
    if (
        hashlib.file_digest(source, "sha256").hexdigest()
        != binary.with_suffix(".sha256").read_text().strip()
    ):
        sys.exit("Antigravity CLI does not match its pinned digest")

unit = subprocess.check_output(["systemctl", "cat", "nexus-antigravity@login.service"], text=True)
properties = []
section = ""
for line in unit.splitlines():
    if line.startswith("["):
        section = line
    elif section == "[Service]" and line and not line.startswith(("#", ";")):
        key, value = line.split("=", 1)
        if key in {"Type", "ExecStart", "StandardInput", "StandardOutput", "StandardError"}:
            continue
        if key == "IPAddressDeny":
            # systemd-run expects literal networks for the unit file's shorthand.
            networks = {
                "localhost": "127.0.0.0/8 ::1/128",
                "link-local": "169.254.0.0/16 fe80::/64",
                "multicast": "224.0.0.0/4 ff00::/8",
            }
            value = " ".join(networks.get(word, word) for word in value.split())
        properties.append(f"--property={key}={value}")

if [prop for prop in properties if prop.startswith("--property=User=")] != [
    "--property=User=nexus-agi"
]:
    sys.exit("socket service has no unambiguous nexus-agi identity")

os.execvp(
    "systemd-run",
    [
        "systemd-run",
        "--quiet",
        "--collect",
        "--wait",
        "--pty",
        "--unit=nexus-antigravity-login",
        *properties,
        str(binary),
        "acp",
        "--login",
    ],
)
