"""
BLACKVAULT — Blender 5.3 Master Asset Pipeline Runner
Generates all 35 editable .blend source files + Y-up glTF 2.0 PBR .glb exports:
  - Architecture & Interactive (16 assets)
  - Furniture, Lab Props & Hero Centerpieces (16 assets)
  - Hero Vehicles & Rigged Tactical Operative (3 assets)

Usage:
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background --python assets/blender/generate_blackvault_assets.py
"""

import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import build_architecture_and_interactive as arch_mod
import build_furniture_and_props as furn_mod
import build_vehicles_and_characters as veh_mod

if __name__ == "__main__":
    print("=== BLACKVAULT BLENDER 5.3 FULL ASSET PIPELINE v3 START ===")
    arch_mod.run_all()
    furn_mod.run_all()
    veh_mod.run_all()
    print("=== ALL 35 .BLEND + .GLB ASSETS EXPORTED SUCCESSFULLY ===")
