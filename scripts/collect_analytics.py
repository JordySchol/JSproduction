#!/usr/bin/env python3
"""Compatibility entry point for the unified weekly impact collector.

Both former commands now share one collection pass, DOI matching, provider status,
and timestamps. The workflow calls collect_impact.py once; running this entry
point manually performs that same complete collection.
"""
from collect_impact import main


if __name__ == "__main__":
    main()
