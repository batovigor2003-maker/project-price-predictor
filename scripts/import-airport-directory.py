"""Convert the public-domain OurAirports CSV into the airport lookup snapshot."""

import argparse
import csv
import json
import re
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv_file", type=Path)
    args = parser.parse_args()
    airports = {}
    kinds = {"small_airport", "medium_airport", "large_airport"}
    with args.csv_file.open(encoding="utf-8-sig", newline="") as source:
        for row in csv.DictReader(source):
            code = row["iata_code"]
            if row["scheduled_service"] == "yes" and row["type"] in kinds and re.fullmatch(r"[A-Z]{3}", code):
                airports[code] = [code, row["municipality"].strip(), row["name"].strip()]

    if "HKT" not in airports or "SVO" not in airports:
        raise ValueError("Airport CSV is incomplete")

    path = Path(__file__).resolve().parents[1] / "src/data/airport-directory.json"
    lines = [json.dumps(airports[code], ensure_ascii=False) for code in sorted(airports)]
    path.write_text("[\n" + ",\n".join(lines) + "\n]\n", encoding="utf-8")
    print(f"Imported {len(airports)} airports")


if __name__ == "__main__":
    main()
