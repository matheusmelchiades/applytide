import Link from "next/link";

// Outside the signed-in shell, so it stays static and bilingual.
export default function NotFound() {
  return (
    <main className="login" style={{ alignItems: "center", justifyContent: "center", gap: 16, textAlign: "center" }}>
      <p className="lbl" style={{ color: "var(--accent-bright)", margin: 0 }}>404</p>
      <h1 className="display" style={{ margin: 0, fontSize: 30 }}>
        Not found <span lang="pt" style={{ color: "var(--on-panel-muted)" }}>· Não encontrado</span>
      </h1>
      <Link href="/" className="go on-dark">
        ApplyTide
      </Link>
    </main>
  );
}
