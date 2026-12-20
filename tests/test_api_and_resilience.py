"""
Smoke & integration tests for:
1. OpenCV SFace ONNX FaceVerifier embeddings
2. OfflineMongoSpooler SQLite enqueue & flush
3. FastAPI core endpoints (/docs, /api/auth/login, /api/cameras, /api/cybersecurity/posture)
"""

import asyncio
import os
import sys
import tempfile
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "backend"))


def test_face_verifier_neural_backend():
    from ai_engine.face.face_verifier import FaceVerifier

    verifier = FaceVerifier()
    assert verifier._backend_available, "Expected neural FaceVerifier backend (InceptionResnetV1 or SFace)"
    dummy_face = np.random.randint(60, 200, (160, 160, 3), dtype=np.uint8)
    emb = verifier.compute_embedding(dummy_face)
    assert emb is not None
    assert emb.shape[0] in (128, 512)
    assert abs(float(np.linalg.norm(emb)) - 1.0) < 1e-3
    print(f"[OK] FaceVerifier neural {emb.shape[0]}-D normalized embedding verified")


def test_offline_mongo_spooler():
    from app.services.store_and_forward import OfflineMongoSpooler

    class _FakeCol:
        def __init__(self):
            self.inserted = []

        async def insert_one(self, doc):
            self.inserted.append(doc)

    with tempfile.TemporaryDirectory() as tmpdir:
        db_path = os.path.join(tmpdir, "spool_test.db")
        spooler = OfflineMongoSpooler(db_path=db_path)
        spooler.enqueue("alerts", {"alert_id": "a1", "severity": "RED"})
        spooler.enqueue("events", {"event_id": "e1", "camera_id": "cam_eb671ef1"})
        assert spooler.pending_count() == 2

        fake_alerts = _FakeCol()
        fake_events = _FakeCol()
        flushed = asyncio.run(spooler.flush_to_mongo({"alerts": fake_alerts, "events": fake_events}))
        assert flushed == 2
        assert spooler.pending_count() == 0
        assert len(fake_alerts.inserted) == 1
        assert len(fake_events.inserted) == 1
    print("[OK] OfflineMongoSpooler enqueue and flush verified")


def test_fastapi_endpoints():
    from fastapi.testclient import TestClient
    from app.main import app

    with TestClient(app) as client:
        r_docs = client.get("/docs")
        assert r_docs.status_code == 200

        r_login = client.post("/api/auth/login", json={"username": "admin", "password": "admin"})
        assert r_login.status_code == 200, f"Login failed: {r_login.text}"
        token = r_login.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        r_cams = client.get("/api/cameras", headers=headers)
        assert r_cams.status_code == 200
        assert isinstance(r_cams.json(), list)

        r_cyber = client.get("/api/cybersecurity/posture", headers=headers)
        assert r_cyber.status_code == 200
        print(f"[OK] FastAPI smoke tests passed (cameras={len(r_cams.json())})")


if __name__ == "__main__":
    test_face_verifier_neural_backend()
    test_fastapi_endpoints()
    test_offline_mongo_spooler()
    print("ALL API & RESILIENCE SMOKE TESTS PASSED!")
