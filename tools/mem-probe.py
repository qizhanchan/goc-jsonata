#!/usr/bin/env python3
"""Memory/restart probe for old rule versions (not part of goc test).

Usage: python3 tools/mem-probe.py [bin/jsonatad]

Creates 200 rules of ~8 KB expressions, compares resident memory with one
version per rule against twenty versions per rule, and measures restart time.
"""
import http.client, json, os, signal, subprocess, sys, tempfile, time, shutil

BIN = sys.argv[1] if len(sys.argv) > 1 else "bin/jsonatad"
RULES = 200
VERSIONS = 20
NUM_ITEMS = 4096  # "1," repeated -> ~8 KB expression


def make_expr(version):
    # Shallow array expression of about 8 KB with many AST nodes.
    return "[" + ",".join(["1"] * (NUM_ITEMS - 1) + [str(version)]) + "]\n"


def rss_mb(pid):
    out = subprocess.check_output(["ps", "-o", "rss=", "-p", str(pid)], text=True).strip()
    return round(int(out) / 1024.0, 1)


class Server:
    def __init__(self, data, port):
        self.port = port
        self.log = open(os.path.join(data, "log"), "ab")
        self.p = subprocess.Popen(
            [BIN, "--addr", f"127.0.0.1:{port}", "--data-dir", data],
            stdout=self.log, stderr=self.log,
        )
        t0 = time.time()
        while True:
            try:
                c = http.client.HTTPConnection("127.0.0.1", port, timeout=0.2)
                c.request("GET", "/healthz")
                r = c.getresponse(); r.read(); c.close()
                if r.status == 200:
                    break
            except Exception:
                if self.p.poll() is not None:
                    raise RuntimeError("server exited")
                time.sleep(0.005)
        self.ready_s = time.time() - t0

    def conn(self):
        return http.client.HTTPConnection("127.0.0.1", self.port, timeout=30)

    def stop(self):
        self.p.send_signal(signal.SIGTERM)
        try:
            self.p.wait(timeout=5)
        except Exception:
            self.p.kill()
        self.log.close()


def fill(data, versions):
    tmp = tempfile.mkdtemp(prefix="memprobe-")
    try:
        s = Server(data, 18121)
        c = s.conn()
        for r in range(RULES):
            for v in range(versions):
                body = json.dumps({"expression": make_expr(v)})
                c.request("PUT", f"/v1/rules/rule{r}", body=body,
                          headers={"Content-Length": str(len(body))})
                resp = c.getresponse(); resp.read()
                if resp.status != 200:
                    raise RuntimeError(f"PUT failed: {resp.status}")
        c.close()
        time.sleep(0.2)
        m = rss_mb(s.p.pid)
        s.stop()
        return m
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def main():
    root = tempfile.mkdtemp(prefix="memprobe-data-")
    try:
        d1 = os.path.join(root, "one")
        d20 = os.path.join(root, "twenty")
        os.makedirs(d1); os.makedirs(d20)
        m1 = fill(d1, 1)
        m20 = fill(d20, VERSIONS)
        # Measure restart time and memory of the 20-version directory.
        s = Server(d20, 18122)
        ready = s.ready_s
        mrestart = rss_mb(s.p.pid)
        # Check an old version still evaluates.
        c = s.conn()
        body = b'{}'
        c.request("POST", "/v1/rules/rule0/evaluate?version=1", body=body,
                  headers={"Content-Length": str(len(body))})
        r = c.getresponse(); out = r.read(); c.close()
        s.stop()
        print(f"rss_one_version_mb={m1} rss_twenty_versions_mb={m20}")
        print(f"restart_seconds={ready:.3f} restart_rss_mb={mrestart}")
        ok = r.status == 200 and out.startswith(b'{"result":[')
        print("old_version_status=%d ok=%s" % (r.status, ok))
    finally:
        shutil.rmtree(root, ignore_errors=True)


if __name__ == "__main__":
    main()
