"""Download CivicDataLab IDEA-FRM (ASDMA 2022) + Open-Meteo Archive and train ML models."""
from datetime import datetime, timezone
import io
import json
from pathlib import Path
import time

import httpx
import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier, HistGradientBoostingRegressor
from sklearn.metrics import mean_absolute_error, r2_score, roc_auc_score
from sklearn.model_selection import GroupKFold

BACKEND_DIR = Path(__file__).resolve().parents[1]
DATA_DIR = BACKEND_DIR / "data"
ARTIFACTS_DIR = BACKEND_DIR / "app" / "ml" / "artifacts"

IDEA_FRM_BASE = "https://raw.githubusercontent.com/CivicDataLab/IDEA-FRM/main"
CSV_SOURCES = {
    "population_affected": f"{IDEA_FRM_BASE}/past_damages/population_affected.csv",
    "relief_distributed": f"{IDEA_FRM_BASE}/government_response/relief_distributed_2022.csv",
    "houses_damaged": f"{IDEA_FRM_BASE}/past_damages/houses_damaged_2022.csv",
    "inmates_camp": f"{IDEA_FRM_BASE}/government_response/inmates_in_relief_camp_2022.csv",
    "roads_damaged": f"{IDEA_FRM_BASE}/past_damages/roads_damaged_2022.csv",
    "bridges_damaged": f"{IDEA_FRM_BASE}/past_damages/bridges_damaged_2022.csv",
}

# Assam district centroids (lat, lon) and projected 2022 district populations
ASSAM_DISTRICTS: dict[str, tuple[float, float, int]] = {
    "baksa": (26.69, 91.42, 1_050_000),
    "bajali": (26.51, 91.19, 280_000),
    "barpeta": (26.32, 91.00, 1_850_000),
    "biswanath": (26.73, 93.15, 680_000),
    "bongaigaon": (26.48, 90.56, 820_000),
    "cachar": (24.83, 92.78, 1_950_000),
    "charaideo": (27.02, 95.03, 520_000),
    "chirang": (26.55, 90.58, 540_000),
    "darrang": (26.45, 92.03, 1_040_000),
    "dhemaji": (27.48, 94.56, 770_000),
    "dhubri": (26.02, 89.99, 2_180_000),
    "dibrugarh": (27.47, 94.91, 1_480_000),
    "dima hasao": (25.18, 93.02, 240_000),
    "goalpara": (26.17, 90.62, 1_130_000),
    "golaghat": (26.52, 93.96, 1_190_000),
    "hailakandi": (24.68, 92.56, 740_000),
    "hojai": (26.00, 92.85, 1_040_000),
    "jorhat": (26.75, 94.22, 1_210_000),
    "kamrup": (26.32, 91.60, 1_690_000),
    "kamrup metro": (26.14, 91.74, 1_420_000),
    "karbi anglong": (26.02, 93.43, 1_060_000),
    "karimganj": (24.86, 92.36, 1_380_000),
    "kokrajhar": (26.40, 90.27, 990_000),
    "lakhimpur": (27.23, 94.10, 1_170_000),
    "majuli": (26.95, 94.17, 190_000),
    "morigaon": (26.25, 92.34, 1_070_000),
    "nagaon": (26.35, 92.68, 2_100_000),
    "nalbari": (26.44, 91.43, 860_000),
    "sivasagar": (26.98, 94.64, 800_000),
    "sonitpur": (26.63, 92.80, 1_490_000),
    "south salmara": (25.88, 89.91, 610_000),
    "tamulpur": (26.64, 91.57, 420_000),
    "tinsukia": (27.49, 95.36, 1_490_000),
    "udalguri": (26.75, 92.10, 930_000),
    "west karbi anglong": (25.92, 92.63, 330_000),
}

DISTRICT_ALIASES = {
    "dima-hasao": "dima hasao",
    "karbi anglong west": "west karbi anglong",
    "karbi-anglong": "karbi anglong",
    "marigaon": "morigaon",
    "sibsagar": "sivasagar",
    "kamrup metropolitan": "kamrup metro",
    "kamrup (m)": "kamrup metro",
    "south salmara mankachar": "south salmara",
    "south salmara-mankachar": "south salmara",
}

FEATURE_NAMES = [
    "rain_1d_mm",
    "rain_3d_mm",
    "rain_7d_mm",
    "temp_max_c",
    "wind_max_kmh",
    "monsoon_day",
    "district_vulnerability",
]


def normalize_district(raw: object) -> str:
    s = str(raw or "").strip().lower()
    s = " ".join(s.split())
    return DISTRICT_ALIASES.get(s, s)


def parse_mixed_date(raw: object) -> str | None:
    val = str(raw or "").strip()
    if not val:
        return None
    for fmt in ("%Y-%m-%d", "%d-%m-%Y", "%m-%d-%Y", "%Y/%m/%d", "%d/%m/%Y"):
        try:
            return datetime.strptime(val, fmt).strftime("%Y-%m-%d")
        except ValueError:
            continue
    return None


def fetch_csv(url: str) -> pd.DataFrame:
    with httpx.Client(timeout=20.0) as client:
        resp = client.get(url)
        resp.raise_for_status()
    raw_bytes = resp.content
    for enc in ("utf-8", "latin1", "cp1252"):
        try:
            text = raw_bytes.decode(enc)
            df = pd.read_csv(io.StringIO(text))
            return df.loc[:, ~df.columns.str.startswith("Unnamed")]
        except UnicodeDecodeError:
            continue
    raise ValueError(f"Unable to decode CSV from {url}")


def fetch_district_weather_2022(district: str, lat: float, lon: float) -> pd.DataFrame:
    url = "https://archive-api.open-meteo.com/v1/archive"
    params = {
        "latitude": lat,
        "longitude": lon,
        "start_date": "2022-05-01",
        "end_date": "2022-10-31",
        "daily": "precipitation_sum,temperature_2m_max,wind_speed_10m_max",
        "timezone": "Asia/Kolkata",
    }
    for attempt in range(4):
        try:
            with httpx.Client(timeout=20.0) as client:
                resp = client.get(url, params=params)
                if resp.status_code == 429:
                    time.sleep(1.5 * (attempt + 1))
                    continue
                resp.raise_for_status()
                daily = resp.json()["daily"]
                wdf = pd.DataFrame(
                    {
                        "date": daily["time"],
                        "rain_1d_mm": pd.to_numeric(pd.Series(daily["precipitation_sum"]), errors="coerce").fillna(0.0),
                        "temp_max_c": pd.to_numeric(pd.Series(daily["temperature_2m_max"]), errors="coerce").fillna(30.0),
                        "wind_max_kmh": pd.to_numeric(pd.Series(daily["wind_speed_10m_max"]), errors="coerce").fillna(10.0),
                    }
                )
                wdf["district"] = district
                wdf["rain_3d_mm"] = wdf["rain_1d_mm"].rolling(3, min_periods=1).sum()
                wdf["rain_7d_mm"] = wdf["rain_1d_mm"].rolling(7, min_periods=1).sum()
                wdf["monsoon_day"] = np.arange(len(wdf), dtype=float)
                return wdf
        except httpx.HTTPError:
            time.sleep(1.0 * (attempt + 1))
    raise RuntimeError(f"Failed to fetch Open-Meteo archive for {district}")


def build_training_frame() -> pd.DataFrame:
    print("Downloading CivicDataLab IDEA-FRM CSVs...")
    pop_df = fetch_csv(CSV_SOURCES["population_affected"])
    rel_df = fetch_csv(CSV_SOURCES["relief_distributed"])
    house_df = fetch_csv(CSV_SOURCES["houses_damaged"])
    camp_df = fetch_csv(CSV_SOURCES["inmates_camp"])
    road_df = fetch_csv(CSV_SOURCES["roads_damaged"])
    bridge_df = fetch_csv(CSV_SOURCES["bridges_damaged"])

    def prep_daily(df: pd.DataFrame, sum_cols: list[str]) -> pd.DataFrame:
        out = df.copy()
        out["district"] = out["District"].map(normalize_district)
        out["date"] = out["Date"].map(parse_mixed_date)
        out = out.dropna(subset=["date"])
        for c in sum_cols:
            out[c] = pd.to_numeric(out[c], errors="coerce").fillna(0.0)
        return out.groupby(["district", "date"], as_index=False)[sum_cols].sum()

    pop_daily = prep_daily(pop_df, ["Population affected"])
    pop_daily = pop_daily.rename(columns={"Population affected": "population_affected"})

    rel_daily = prep_daily(rel_df, ["Rice (in Q)", "Dal (in Q)", "Salt (in Q)", "M. Oil (in L)"])
    rel_daily["food_packets_distributed"] = (rel_daily["Rice (in Q)"] + rel_daily["Dal (in Q)"]) * 50.0

    house_daily = prep_daily(house_df, ["Fully Total", "Partially Total"])
    house_daily["houses_damaged"] = house_daily["Fully Total"] + house_daily["Partially Total"]

    camp_daily = prep_daily(camp_df, ["Number of inmates"])
    camp_daily = camp_daily.rename(columns={"Number of inmates": "camp_inmates"})

    road_daily = prep_daily(road_df, ["Number of damages"]).rename(columns={"Number of damages": "roads_damaged"})
    bridge_daily = prep_daily(bridge_df, ["Number of damages"]).rename(columns={"Number of damages": "bridges_damaged"})

    # Combine all ASDMA district-date observations
    merged = pop_daily.merge(rel_daily[["district", "date", "food_packets_distributed"]], on=["district", "date"], how="outer")
    merged = merged.merge(house_daily[["district", "date", "houses_damaged"]], on=["district", "date"], how="left")
    merged = merged.merge(camp_daily[["district", "date", "camp_inmates"]], on=["district", "date"], how="left")
    merged = merged.merge(road_daily[["district", "date", "roads_damaged"]], on=["district", "date"], how="left")
    merged = merged.merge(bridge_daily[["district", "date", "bridges_damaged"]], on=["district", "date"], how="left")

    for col in ("population_affected", "food_packets_distributed", "houses_damaged", "camp_inmates", "roads_damaged", "bridges_damaged"):
        merged[col] = merged[col].fillna(0.0)

    merged = merged[merged["district"].isin(ASSAM_DISTRICTS)].copy()
    merged["district_population"] = merged["district"].map(lambda d: ASSAM_DISTRICTS[d][2])
    merged["affected_ratio"] = np.clip(merged["population_affected"] / merged["district_population"], 0.0, 1.0)
    merged["road_cutoff_event"] = ((merged["roads_damaged"] > 0) | (merged["bridges_damaged"] > 0)).astype(int)

    # Derive static district vulnerability baseline from house damage + camp intensity
    dist_stats = merged.groupby("district", as_index=False).agg(
        mean_houses=("houses_damaged", "mean"),
        mean_inmates=("camp_inmates", "mean"),
        pop=("district_population", "first"),
    )
    raw_vul = (dist_stats["mean_houses"] / 500.0) + (dist_stats["mean_inmates"] / dist_stats["pop"] * 20.0)
    vul_norm = np.clip(0.25 + 0.55 * (raw_vul / (raw_vul.max() or 1.0)), 0.25, 0.85)
    vul_map = dict(zip(dist_stats["district"], vul_norm))
    merged["district_vulnerability"] = merged["district"].map(vul_map).fillna(0.5)

    districts_present = sorted(merged["district"].unique())
    print(f"Fetching 2022 Open-Meteo archive weather for {len(districts_present)} Assam districts...")
    weather_frames = []
    for d in districts_present:
        lat, lon, _pop = ASSAM_DISTRICTS[d]
        weather_frames.append(fetch_district_weather_2022(d, lat, lon))
        time.sleep(0.12)
    weather_all = pd.concat(weather_frames, ignore_index=True)

    full_df = merged.merge(weather_all, on=["district", "date"], how="inner")
    full_df = full_df.sort_values(["date", "district"]).reset_index(drop=True)
    return full_df


def train_and_save() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)

    df = build_training_frame()
    csv_path = DATA_DIR / "assam_flood_training.csv"
    df.to_csv(csv_path, index=False)
    print(f"Saved training dataset: {csv_path} ({len(df)} rows, {df['district'].nunique()} districts)")

    X = df[FEATURE_NAMES].to_numpy(dtype=float)
    y_ratio_log = np.log1p(df["affected_ratio"].to_numpy(dtype=float) * 100.0)
    y_cutoff = df["road_cutoff_event"].to_numpy(dtype=int)
    groups = df["district"].to_numpy()

    gkf = GroupKFold(n_splits=min(5, df["district"].nunique()))

    # 1. Affected population ratio model (monotonic in rainfall & vulnerability)
    oof_ratio_pred = np.zeros_like(y_ratio_log)
    for train_idx, val_idx in gkf.split(X, y_ratio_log, groups):
        m = HistGradientBoostingRegressor(
            max_depth=4,
            learning_rate=0.06,
            max_iter=180,
            monotonic_cst=[1, 1, 1, 0, 0, 0, 1],
            random_state=42,
        )
        m.fit(X[train_idx], y_ratio_log[train_idx])
        oof_ratio_pred[val_idx] = m.predict(X[val_idx])

    affected_mae = float(mean_absolute_error(y_ratio_log, oof_ratio_pred))
    affected_r2 = float(r2_score(y_ratio_log, oof_ratio_pred))

    affected_model = HistGradientBoostingRegressor(
        max_depth=4,
        learning_rate=0.06,
        max_iter=180,
        monotonic_cst=[1, 1, 1, 0, 0, 0, 1],
        random_state=42,
    )
    affected_model.fit(X, y_ratio_log)

    # 2. Food demand model trained on ASDMA relief_distributed rows with affected population > 0
    food_mask = (df["food_packets_distributed"] > 0) & (df["population_affected"] > 0)
    food_df = df[food_mask].copy()
    food_per_100 = np.clip(
        (food_df["food_packets_distributed"] / food_df["population_affected"]) * 100.0,
        5.0,
        120.0,
    )
    y_food = np.log1p(food_per_100.to_numpy(dtype=float))
    X_food = food_df[FEATURE_NAMES].to_numpy(dtype=float)
    food_groups = food_df["district"].to_numpy()

    food_gkf = GroupKFold(n_splits=min(5, food_df["district"].nunique()))
    oof_food_pred = np.zeros_like(y_food)
    for train_idx, val_idx in food_gkf.split(X_food, y_food, food_groups):
        fm = HistGradientBoostingRegressor(max_depth=4, learning_rate=0.06, max_iter=150, random_state=42)
        fm.fit(X_food[train_idx], y_food[train_idx])
        oof_food_pred[val_idx] = fm.predict(X_food[val_idx])
    food_mae = float(mean_absolute_error(y_food, oof_food_pred))

    food_model = HistGradientBoostingRegressor(max_depth=4, learning_rate=0.06, max_iter=150, random_state=42)
    food_model.fit(X_food, y_food)

    # 3. Road/bridge cut-off classifier
    oof_cutoff_prob = np.zeros(len(df), dtype=float)
    for train_idx, val_idx in gkf.split(X, y_cutoff, groups):
        cm = HistGradientBoostingClassifier(
            max_depth=4,
            learning_rate=0.06,
            max_iter=150,
            monotonic_cst=[1, 1, 1, 0, 0, 0, 1],
            random_state=42,
        )
        cm.fit(X[train_idx], y_cutoff[train_idx])
        oof_cutoff_prob[val_idx] = cm.predict_proba(X[val_idx])[:, 1]
    cutoff_auc = float(roc_auc_score(y_cutoff, oof_cutoff_prob))

    cutoff_model = HistGradientBoostingClassifier(
        max_depth=4,
        learning_rate=0.06,
        max_iter=150,
        monotonic_cst=[1, 1, 1, 0, 0, 0, 1],
        random_state=42,
    )
    cutoff_model.fit(X, y_cutoff)

    bundle = {
        "affected_ratio_model": affected_model,
        "food_demand_model": food_model,
        "road_cutoff_model": cutoff_model,
        "feature_names": FEATURE_NAMES,
    }
    model_path = ARTIFACTS_DIR / "flood_predictor.joblib"
    joblib.dump(bundle, model_path)

    metadata = {
        "model_version": "1.0.0",
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "datasets": [
            {
                "name": "CivicDataLab IDEA-FRM (Assam ASDMA / FRIMS 2022)",
                "url": "https://github.com/CivicDataLab/IDEA-FRM",
                "license": "CC-BY 4.0",
            },
            {
                "name": "Open-Meteo Historical Weather Archive (2022 Monsoon)",
                "url": "https://archive-api.open-meteo.com/v1/archive",
                "license": "CC-BY 4.0",
            },
        ],
        "training_rows": int(len(df)),
        "food_training_rows": int(len(food_df)),
        "districts_count": int(df["district"].nunique()),
        "positive_road_cutoff_rate": round(float(y_cutoff.mean()), 4),
        "feature_names": FEATURE_NAMES,
        "cv_strategy": "GroupKFold(n_splits=5, group=district)",
        "metrics": {
            "affected_ratio_log_mae": round(affected_mae, 4),
            "affected_ratio_log_r2": round(affected_r2, 4),
            "food_demand_log_mae": round(food_mae, 4),
            "road_cutoff_roc_auc": round(cutoff_auc, 4),
        },
        "limitations": (
            "Trained on 2022 Assam district-level ASDMA reports joined with Open-Meteo archive weather. "
            "Predictions are baseline estimates for blackout villages and must be reviewed by human coordinators."
        ),
    }
    meta_path = ARTIFACTS_DIR / "model_metadata.json"
    meta_path.write_text(json.dumps(metadata, indent=2), encoding="utf-8")
    print(f"Saved model bundle: {model_path}")
    print(f"Saved metadata:     {meta_path}")
    print("CV Metrics:", json.dumps(metadata["metrics"], indent=2))


if __name__ == "__main__":
    train_and_save()
