import argparse
from collections import Counter
from datetime import datetime, timedelta, timezone
import gzip
from pathlib import Path
import re

LOG_NAME = "checkbilet-forecast-observation.log"
ACTIONS = ("price_check", "forecast_refresh")
LIMITED_RESULTS = {"REJECTED_DRY_RUN", "DELAYED_DRY_RUN"}


def utc_timestamp(value):
    try:
        parsed = datetime.fromisoformat(value)
        if parsed.tzinfo is None:
            raise ValueError
        return parsed.astimezone(timezone.utc)
    except ValueError as error:
        raise argparse.ArgumentTypeError("Use an ISO timestamp with a time zone.") from error


def summarize(log_directory, since, until):
    total = Counter()
    limited = Counter()
    rejected = Counter()
    first_timestamp = since.timestamp()
    end_timestamp = until.timestamp()
    rotated_name = re.compile(re.escape(LOG_NAME) + r"\.\d+(?:\.gz)?$")
    for path in log_directory.glob(f"{LOG_NAME}*"):
        if path.name != LOG_NAME and not rotated_name.fullmatch(path.name):
            continue
        open_log = gzip.open if path.suffix == ".gz" else Path.open
        with open_log(path, "rt", encoding="utf-8") as entries:
            for entry in entries:
                timestamp, action, _, result = entry.split()
                if action not in ACTIONS or not first_timestamp <= float(timestamp) < end_timestamp:
                    continue
                total[action] += 1
                if result in LIMITED_RESULTS:
                    limited[action] += 1
                elif result == "REJECTED":
                    rejected[action] += 1
    return total, limited, rejected


def main():
    now = datetime.now(timezone.utc)
    parser = argparse.ArgumentParser(description="Summarize forecast request observation logs.")
    parser.add_argument("--since", type=utc_timestamp, default=now - timedelta(days=1))
    parser.add_argument("--until", type=utc_timestamp, default=now)
    parser.add_argument("--log-directory", type=Path, default=Path("/var/log/nginx"))
    args = parser.parse_args()
    if args.since >= args.until:
        parser.error("--since must be earlier than --until.")

    total, limited, rejected = summarize(args.log_directory, args.since, args.until)
    print(f"From {args.since.isoformat()} to {args.until.isoformat()} (exclusive)")
    print("action\trequests\twould_be_limited\trejected")
    for action in ACTIONS:
        print(f"{action}\t{total[action]}\t{limited[action]}\t{rejected[action]}")


if __name__ == "__main__":
    main()
