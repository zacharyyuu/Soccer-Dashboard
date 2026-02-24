#!/usr/bin/env python3
"""
SQLite → Firestore Migration Script

Migrates all data from the SQLite database to Firestore using firebase-admin SDK.
Run this script server-side (it bypasses security rules).

Usage:
  export GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account.json
  python scripts/migrate-to-firestore.py

Or specify a custom Firebase project:
  python scripts/migrate-to-firestore.py --project-id your-project-id
"""

import argparse
import json
import os
import sys
import uuid
from datetime import datetime
from pathlib import Path

import firebase_admin
from firebase_admin import auth as firebase_auth
from firebase_admin import credentials, firestore
from sqlalchemy import create_engine, text

# Add backend to path
sys.path.insert(0, str(Path(__file__).parent.parent / "backend"))

BATCH_LIMIT = 500  # Firestore batch write limit


def get_db_engine():
    db_path = Path(__file__).parent.parent / "backend" / "soccer_analytics.db"
    if not db_path.exists():
        print(f"ERROR: Database not found at {db_path}")
        sys.exit(1)
    return create_engine(f"sqlite:///{db_path}")


def init_firebase(project_id=None):
    if project_id:
        cred = credentials.ApplicationDefault()
        firebase_admin.initialize_app(cred, {"projectId": project_id})
    elif os.environ.get("GOOGLE_APPLICATION_CREDENTIALS"):
        cred = credentials.Certificate(os.environ["GOOGLE_APPLICATION_CREDENTIALS"])
        firebase_admin.initialize_app(cred)
    else:
        print("ERROR: Set GOOGLE_APPLICATION_CREDENTIALS or pass --project-id")
        sys.exit(1)
    return firestore.client()


def batched_write(db_fs, operations):
    """Execute operations in batches of 500."""
    for i in range(0, len(operations), BATCH_LIMIT):
        batch = db_fs.batch()
        chunk = operations[i : i + BATCH_LIMIT]
        for op in chunk:
            op(batch)
        batch.commit()
        print(f"  Committed batch {i // BATCH_LIMIT + 1} ({len(chunk)} ops)")


def migrate_teams(engine, db_fs):
    print("\n=== Migrating Teams ===")
    with engine.connect() as conn:
        rows = conn.execute(text("SELECT * FROM teams")).fetchall()

    ops = []
    for row in rows:
        doc_id = str(row[0])  # id
        data = {
            "name": row[1],  # name
            "teamCode": row[2],  # team_code
            "createdAt": row[3] or datetime.now().isoformat(),  # created_at
        }
        ops.append(lambda batch, d=data, did=doc_id: batch.set(db_fs.collection("teams").document(did), d))

    batched_write(db_fs, ops)
    print(f"  Migrated {len(rows)} teams")
    return {row[0]: str(row[0]) for row in rows}


def migrate_users(engine, db_fs):
    print("\n=== Migrating Users ===")
    with engine.connect() as conn:
        rows = conn.execute(text("SELECT * FROM users")).fetchall()

    id_map = {}
    for row in rows:
        legacy_id = row[0]
        email = row[2]  # email
        name = row[1]  # name

        # Create Firebase Auth user
        try:
            fb_user = firebase_auth.create_user(
                email=email,
                password="TempPass123!",  # Users will need to reset
                display_name=name,
            )
            uid = fb_user.uid
        except firebase_auth.EmailAlreadyExistsError:
            fb_user = firebase_auth.get_user_by_email(email)
            uid = fb_user.uid
        except Exception as e:
            print(f"  WARNING: Could not create auth user for {email}: {e}")
            uid = str(uuid.uuid4())

        id_map[legacy_id] = uid

        user_data = {
            "name": name,
            "email": email,
            "role": row[3],  # role
            "status": row[4],  # status
            "playerId": str(row[6]) if row[6] else None,  # player_id
            "team": row[7],  # team
            "legacyId": legacy_id,
            "accessCode": row[5],  # access_code
            "createdAt": row[8] or datetime.now().isoformat(),  # created_at
            "lastLogin": row[9],  # last_login
        }
        db_fs.collection("users").document(uid).set(user_data)

    print(f"  Migrated {len(rows)} users")
    return id_map


def migrate_players(engine, db_fs):
    print("\n=== Migrating Players ===")
    with engine.connect() as conn:
        rows = conn.execute(text("SELECT * FROM players")).fetchall()

    ops = []
    for row in rows:
        doc_id = str(row[0])  # id
        data = {
            "name": row[1],
            "number": row[2],
            "position": row[3],
            "alternativePositions": row[4],
            "team": row[5],
            "photoUrl": row[6],
            "createdAt": row[7] or datetime.now().isoformat(),
        }
        ops.append(lambda batch, d=data, did=doc_id: batch.set(db_fs.collection("players").document(did), d))

    batched_write(db_fs, ops)
    print(f"  Migrated {len(rows)} players")
    return {row[0]: str(row[0]) for row in rows}


def migrate_matches(engine, db_fs):
    print("\n=== Migrating Matches ===")
    with engine.connect() as conn:
        rows = conn.execute(text("SELECT * FROM matches")).fetchall()

    ops = []
    for row in rows:
        doc_id = str(row[0])
        data = {
            "date": row[1],
            "opponent": row[2],
            "team": row[3] or "",
            "homeScore": row[4] or 0,
            "awayScore": row[5] or 0,
            "venue": row[6],
            "notes": row[7],
            "createdAt": row[8] or datetime.now().isoformat(),
        }
        ops.append(lambda batch, d=data, did=doc_id: batch.set(db_fs.collection("matches").document(did), d))

    batched_write(db_fs, ops)
    print(f"  Migrated {len(rows)} matches")
    return {row[0]: str(row[0]) for row in rows}


def migrate_player_stats(engine, db_fs):
    print("\n=== Migrating Player Stats ===")
    with engine.connect() as conn:
        rows = conn.execute(text("SELECT * FROM player_stats")).fetchall()

    ops = []
    for row in rows:
        # Use playerId_matchId_half as doc ID
        half = row[3] if row[3] is not None else "total"
        doc_id = f"{row[1]}_{row[2]}_{half}"
        data = {
            "playerId": str(row[1]),
            "matchId": str(row[2]),
            "half": row[3],
            "positionPlayed": row[4],
            "minutesPlayed": row[5] or 0,
            "goals": row[6] or 0,
            "assists": row[7] or 0,
            "shots": row[8] or 0,
            "shotsOnTarget": row[9] or 0,
            "xg": row[10] or 0,
            "passesCompleted": row[11] or 0,
            "passesAttempted": row[12] or 0,
            "longPassesCompleted": row[13] or 0,
            "longPassesAttempted": row[14] or 0,
            "dribblesCompleted": row[15] or 0,
            "dribblesAttempted": row[16] or 0,
            "duelsWon": row[17] or 0,
            "duelsTotal": row[18] or 0,
            "interceptions": row[19] or 0,
            "clearances": row[20] or 0,
            "tackles": row[21] or 0,
            "tacklesWon": row[22] or 0,
            "fouls": row[23] or 0,
            "foulsSuffered": row[24] or 0,
            "distanceCovered": row[25] or 0,
            "highSpeedDistance": row[26] or 0,
            "sprints": row[27] or 0,
            "crossesCompleted": row[28] or 0,
            "crossesAttempted": row[29] or 0,
            "passesFinalThirdCompleted": row[30] or 0,
            "passesFinalThirdAttempted": row[31] or 0,
            "yellowCards": row[32] or 0,
            "redCards": row[33] or 0,
            "createdAt": row[34] or datetime.now().isoformat(),
        }
        ops.append(
            lambda batch, d=data, did=doc_id: batch.set(db_fs.collection("player_stats").document(did), d)
        )

    batched_write(db_fs, ops)
    print(f"  Migrated {len(rows)} player stats records")


def migrate_unified_events(engine, db_fs):
    print("\n=== Migrating Unified Events ===")
    with engine.connect() as conn:
        rows = conn.execute(text("SELECT * FROM events")).fetchall()

    ops = []
    for row in rows:
        doc_id = str(row[0])  # UUID already
        data = {
            "matchId": str(row[1]),
            "timestamp": row[2] or 0,
            "period": row[3] or 1,
            "team": row[4] or "",
            "eventType": row[5],
            "x": row[6] or 0,
            "y": row[7] or 0,
            "source": row[8] or "manual",
            "playerName": row[9],
            "playerId": str(row[10]) if row[10] else None,
            "endX": row[11],
            "endY": row[12],
            "outcome": row[13],
            "bodyPart": row[14],
            "subType": row[15],
            "xg": row[16],
            "isProgressive": bool(row[17]) if row[17] is not None else False,
            "confidence": row[18],
            "createdAt": row[20] or datetime.now().isoformat(),
            "updatedAt": row[21] or datetime.now().isoformat(),
        }
        ops.append(
            lambda batch, d=data, did=doc_id: batch.set(db_fs.collection("unified_events").document(did), d)
        )

    batched_write(db_fs, ops)
    print(f"  Migrated {len(rows)} unified events")


def migrate_positions(engine, db_fs):
    print("\n=== Migrating Positions (batched) ===")
    with engine.connect() as conn:
        rows = conn.execute(text("SELECT * FROM positions ORDER BY player_id, match_id, timestamp")).fetchall()

    # Group by player+match
    groups = {}
    for row in rows:
        key = (row[1], row[2])  # player_id, match_id
        if key not in groups:
            groups[key] = []
        groups[key].append({"timestamp": row[3], "x": row[4], "y": row[5]})

    total_batches = 0
    ops = []
    for (player_id, match_id), positions in groups.items():
        for i in range(0, len(positions), 500):
            chunk = positions[i : i + 500]
            batch_index = i // 500
            data = {
                "playerId": str(player_id),
                "matchId": str(match_id),
                "batchIndex": batch_index,
                "positions": chunk,
            }
            ops.append(lambda batch, d=data: batch.set(db_fs.collection("position_batches").document(), d))
            total_batches += 1

    batched_write(db_fs, ops)
    print(f"  Migrated {len(rows)} positions into {total_batches} batches")


def migrate_conversations(engine, db_fs, user_map):
    print("\n=== Migrating Conversations & Messages ===")
    with engine.connect() as conn:
        convs = conn.execute(text("SELECT * FROM conversations")).fetchall()
        participants = conn.execute(text("SELECT * FROM conversation_participants")).fetchall()
        messages = conn.execute(text("SELECT * FROM messages")).fetchall()

    # Build participant map
    conv_participants = {}
    for p in participants:
        cid = p[1]  # conversation_id
        uid = p[2]  # user_id
        if cid not in conv_participants:
            conv_participants[cid] = []
        mapped_uid = user_map.get(uid, str(uid))
        conv_participants[cid].append(mapped_uid)

    # Build messages map
    conv_messages = {}
    for m in messages:
        cid = m[1]  # conversation_id
        if cid not in conv_messages:
            conv_messages[cid] = []
        conv_messages[cid].append(m)

    conv_id_map = {}
    for conv in convs:
        legacy_id = conv[0]
        participant_ids = conv_participants.get(legacy_id, [])

        # Find last message
        msgs = conv_messages.get(legacy_id, [])
        last_msg = None
        if msgs:
            last = sorted(msgs, key=lambda m: m[4] or "")[-1]  # by created_at
            sender_uid = user_map.get(last[2], str(last[2]))
            last_msg = {
                "content": last[3],
                "senderId": sender_uid,
                "senderName": "",
                "createdAt": last[4] or datetime.now().isoformat(),
            }

        conv_data = {
            "title": conv[1],
            "participantIds": participant_ids,
            "lastMessage": last_msg,
            "createdAt": conv[2] or datetime.now().isoformat(),
            "updatedAt": conv[3] or datetime.now().isoformat(),
        }

        doc_id = str(legacy_id)
        conv_id_map[legacy_id] = doc_id
        db_fs.collection("conversations").document(doc_id).set(conv_data)

        # Migrate messages as subcollection
        for msg in msgs:
            sender_uid = user_map.get(msg[2], str(msg[2]))
            msg_data = {
                "senderId": sender_uid,
                "senderName": "",
                "content": msg[3],
                "eventRef": str(msg[5]) if msg[5] else None,
                "eventType": msg[6],
                "eventPlayer": msg[7],
                "eventMinute": msg[8],
                "matchId": str(msg[9]) if msg[9] else None,
                "matchInfo": msg[10],
                "createdAt": msg[4] or datetime.now().isoformat(),
            }
            db_fs.collection("conversations").document(doc_id).collection("messages").add(msg_data)

    print(f"  Migrated {len(convs)} conversations with {sum(len(v) for v in conv_messages.values())} messages")


def migrate_league_tables(engine, db_fs):
    print("\n=== Migrating League Tables ===")
    with engine.connect() as conn:
        tables = conn.execute(text("SELECT * FROM league_tables")).fetchall()
        standings = conn.execute(text("SELECT * FROM league_standings")).fetchall()

    # Group standings by table
    table_standings = {}
    for s in standings:
        tid = s[1]  # league_table_id
        if tid not in table_standings:
            table_standings[tid] = []
        table_standings[tid].append(s)

    for table in tables:
        doc_id = str(table[0])
        table_data = {
            "ourTeam": table[1],
            "leagueName": table[2],
            "scrapeUrl": table[3],
            "updatedAt": table[4] or datetime.now().isoformat(),
        }
        db_fs.collection("league_tables").document(doc_id).set(table_data)

        for s in table_standings.get(table[0], []):
            standing_data = {
                "position": s[2],
                "teamName": s[3],
                "played": s[4] or 0,
                "won": s[5] or 0,
                "drawn": s[6] or 0,
                "lost": s[7] or 0,
                "goalsFor": s[8] or 0,
                "goalsAgainst": s[9] or 0,
                "goalDifference": s[10] or 0,
                "points": s[11] or 0,
                "isOurTeam": bool(s[12]),
            }
            db_fs.collection("league_tables").document(doc_id).collection("standings").add(standing_data)

    print(f"  Migrated {len(tables)} league tables")


def migrate_videos(engine, db_fs, user_map):
    print("\n=== Migrating Video Metadata ===")
    with engine.connect() as conn:
        videos = conn.execute(text("SELECT * FROM match_videos")).fetchall()
        clips = conn.execute(text("SELECT * FROM video_clips")).fetchall()
        highlights_rows = conn.execute(text("SELECT * FROM highlights")).fetchall()
        highlight_clips = conn.execute(text("SELECT * FROM highlight_clips")).fetchall()

    video_id_map = {}
    for v in videos:
        doc_id = str(v[0])
        video_id_map[v[0]] = doc_id
        data = {
            "matchId": str(v[1]) if v[1] else None,
            "title": v[2],
            "filename": v[3],
            "storagePath": v[4] or "",
            "duration": v[5],
            "thumbnailPath": v[6],
            "uploadedBy": user_map.get(v[7], str(v[7])),
            "status": "ready",
            "createdAt": v[8] or datetime.now().isoformat(),
        }
        db_fs.collection("match_videos").document(doc_id).set(data)

    print(f"  Migrated {len(videos)} videos")

    clip_id_map = {}
    for c in clips:
        doc_id = str(c[0])
        clip_id_map[c[0]] = doc_id
        data = {
            "videoId": video_id_map.get(c[1], str(c[1])),
            "eventId": str(c[2]) if c[2] else None,
            "title": c[3],
            "startTime": c[4],
            "endTime": c[5],
            "storagePath": c[6],
            "thumbnailPath": c[7],
            "status": c[8] or "pending",
            "playerName": c[9],
            "eventType": c[10],
            "shareToken": c[11],
            "createdAt": c[12] or datetime.now().isoformat(),
        }
        db_fs.collection("video_clips").document(doc_id).set(data)

    print(f"  Migrated {len(clips)} clips")

    # Group highlight clips
    hl_clips = {}
    for hc in highlight_clips:
        hid = hc[1]  # highlight_id
        if hid not in hl_clips:
            hl_clips[hid] = []
        hl_clips[hid].append(hc)

    for h in highlights_rows:
        doc_id = str(h[0])
        data = {
            "title": h[1],
            "highlightType": h[2] or "custom",
            "matchId": str(h[3]) if h[3] else None,
            "playerId": str(h[4]) if h[4] else None,
            "storagePath": h[5],
            "thumbnailPath": h[6],
            "status": h[7] or "pending",
            "shareToken": h[8],
            "createdBy": user_map.get(h[9], str(h[9])),
            "createdAt": h[10] or datetime.now().isoformat(),
        }
        db_fs.collection("highlights").document(doc_id).set(data)

        for hc in hl_clips.get(h[0], []):
            db_fs.collection("highlights").document(doc_id).collection("clips").add(
                {
                    "clipId": clip_id_map.get(hc[2], str(hc[2])),
                    "orderIndex": hc[3] or 0,
                }
            )

    print(f"  Migrated {len(highlights_rows)} highlights")


def migrate_team_members(engine, db_fs, user_map):
    print("\n=== Migrating Team Members ===")
    with engine.connect() as conn:
        rows = conn.execute(text("SELECT * FROM team_members")).fetchall()

    for row in rows:
        team_id = str(row[2])  # team_id
        user_id = user_map.get(row[1], str(row[1]))  # user_id
        data = {
            "userId": user_id,
            "role": row[3] or "player",
            "joinedAt": row[4] or datetime.now().isoformat(),
        }
        db_fs.collection("teams").document(team_id).collection("members").add(data)

    print(f"  Migrated {len(rows)} team memberships")


def verify_migration(engine, db_fs):
    print("\n=== Verification ===")
    collections = [
        "teams", "users", "players", "matches", "player_stats",
        "unified_events", "position_batches", "conversations",
        "league_tables", "match_videos", "video_clips", "highlights",
    ]

    for coll_name in collections:
        docs = list(db_fs.collection(coll_name).limit(1).stream())
        count_docs = len(list(db_fs.collection(coll_name).stream()))
        status = "OK" if count_docs > 0 or coll_name in ["position_batches"] else "EMPTY"
        print(f"  {coll_name}: {count_docs} docs [{status}]")


def main():
    parser = argparse.ArgumentParser(description="Migrate SQLite to Firestore")
    parser.add_argument("--project-id", help="Firebase project ID")
    parser.add_argument("--skip-auth", action="store_true", help="Skip Firebase Auth user creation")
    parser.add_argument("--verify-only", action="store_true", help="Only run verification")
    args = parser.parse_args()

    engine = get_db_engine()
    db_fs = init_firebase(args.project_id)

    if args.verify_only:
        verify_migration(engine, db_fs)
        return

    print("Starting migration: SQLite -> Firestore")
    print("=" * 50)

    # Migration order (dependency-aware):
    team_map = migrate_teams(engine, db_fs)
    user_map = migrate_users(engine, db_fs)
    player_map = migrate_players(engine, db_fs)
    match_map = migrate_matches(engine, db_fs)
    migrate_player_stats(engine, db_fs)
    migrate_unified_events(engine, db_fs)
    migrate_positions(engine, db_fs)
    migrate_conversations(engine, db_fs, user_map)
    migrate_league_tables(engine, db_fs)
    migrate_videos(engine, db_fs, user_map)
    migrate_team_members(engine, db_fs, user_map)

    verify_migration(engine, db_fs)

    print("\n" + "=" * 50)
    print("Migration complete!")
    print("NOTE: All migrated users have temporary password 'TempPass123!'")
    print("      They should reset their password on first login.")


if __name__ == "__main__":
    main()
