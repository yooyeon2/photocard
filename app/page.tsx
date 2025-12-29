"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabaseClient";

type CardRow = {
  id: string;
  user_id: string;
  title: string;
  group_name: string | null;
  image_url: string | null;
  owned: boolean | null;
  created_at?: string;
};

export default function Home() {
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [authMsg, setAuthMsg] = useState("");

  const [userId, setUserId] = useState<string | null>(null);

  const [cards, setCards] = useState<CardRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [newTitle, setNewTitle] = useState("");
  const [newGroup, setNewGroup] = useState("");
  const [newImageUrl, setNewImageUrl] = useState("");

  const [filter, setFilter] = useState<"all" | "owned" | "missing">("all");
  const [query, setQuery] = useState("");

  // 1) 로그인 상태 읽기
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setUserId(data.session?.user?.id ?? null);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user?.id ?? null);
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  // 2) 카드 목록 가져오기
  async function loadCards(uid: string) {
    setLoading(true);
    const { data, error } = await supabase
      .from("cards")
      .select("id, user_id, title, group_name, image_url, owned, created_at")
      .eq("user_id", uid)
      .order("created_at", { ascending: false });

    if (error) {
      console.error(error);
      alert("카드 목록을 불러오지 못했어요: " + error.message);
      setLoading(false);
      return;
    }
    setCards((data as CardRow[]) ?? []);
    setLoading(false);
  }

  useEffect(() => {
    if (!userId) return;
    loadCards(userId);
  }, [userId]);

  // 3) 회원가입 / 로그인 / 로그아웃
  async function signUp() {
    setAuthMsg("");
    const { error } = await supabase.auth.signUp({ email, password: pw });
    if (error) return setAuthMsg(error.message);
    setAuthMsg("회원가입 완료! (Confirm email이 켜져 있으면 이메일 인증 후 로그인돼요)");
  }

  async function signIn() {
    setAuthMsg("");
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password: pw,
    });
    if (error) return setAuthMsg(error.message);
    setAuthMsg("");
  }

  async function signOut() {
    await supabase.auth.signOut();
    setCards([]);
  }

  // 4) 카드 추가
  async function addCard() {
    if (!userId) return;
    const title = newTitle.trim();
    if (!title) return alert("포토카드 이름(title)을 입력해 주세요.");

    const image_url = newImageUrl.trim() || null;
    const group_name = newGroup.trim() || null;

    const { error } = await supabase.from("cards").insert({
      user_id: userId,
      title,
      group_name,
      image_url,
      owned: false,
    });

    if (error) {
      console.error(error);
      return alert("추가 실패: " + error.message);
    }

    showToast("추가 완료");
    setNewTitle("");
    setNewGroup("");
    setNewImageUrl("");
    loadCards(userId);
  }

  // 5) 보유 토글
  async function toggleOwned(card: CardRow) {
    if (!userId) return;
    const next = !(card.owned ?? false);

    const { error } = await supabase
      .from("cards")
      .update({ owned: next })
      .eq("id", card.id)
      .eq("user_id", userId);

    if (error) {
      console.error(error);
      return alert("변경 실패: " + error.message);
    }

    setCards((prev) =>
      prev.map((c) => (c.id === card.id ? { ...c, owned: next } : c))
    );
  }

  // 6) 삭제(원하면)
  async function removeCard(card: CardRow) {
    if (!userId) return;
    const ok = confirm(`"${card.title}" 삭제할까요?`);
    if (!ok) return;

    const { error } = await supabase
      .from("cards")
      .delete()
      .eq("id", card.id)
      .eq("user_id", userId);

    if (error) return alert("삭제 실패: " + error.message);
    setCards((prev) => prev.filter((c) => c.id !== card.id));
  }

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();

    return cards
      .filter((c) => {
        const owned = c.owned ?? false;
        if (filter === "owned" && !owned) return false;
        if (filter === "missing" && owned) return false;
        return true;
      })
      .filter((c) => {
        if (!q) return true;
        return (
          c.title.toLowerCase().includes(q) ||
          (c.group_name ?? "").toLowerCase().includes(q)
        );
      });
  }, [cards, filter, query]);

  // 로그인 전 화면
  if (!userId) {
    return (
      <main style={styles.wrap}>
        <h1 style={styles.h1}>📷 포토카드 보유 체크</h1>
        <p style={styles.sub}>
          이제부터는 DB에 저장되어 새로고침해도 안 날아갑니다.
        </p>

        <div style={styles.authBox}>
          <input
            style={styles.input}
            placeholder="이메일"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <input
            style={styles.input}
            placeholder="비밀번호"
            type="password"
            value={pw}
            onChange={(e) => setPw(e.target.value)}
          />

          <div style={styles.row}>
            <button style={styles.btnPrimary} onClick={signIn}>
              로그인
            </button>
            <button style={styles.btnGhost} onClick={signUp}>
              회원가입
            </button>
          </div>

          {authMsg ? <p style={styles.err}>{authMsg}</p> : null}
        </div>
      </main>
    );
  }

  // 로그인 후 화면(영상 느낌: 카드 그리드)
  return (
    <main style={styles.wrap}>
      <div style={styles.topRow}>
        <div>
          <h1 style={styles.h1}>📷 포토카드 보유 체크</h1>
          <p style={styles.sub}>카드를 클릭하면 보유/미보유가 바뀝니다.</p>
        </div>
        <button style={styles.btnGhost} onClick={signOut}>
          로그아웃
        </button>
      </div>

      {/* 추가 폼 */}
      <div style={styles.addBox}>
        <input
          style={styles.input}
          placeholder="포토카드 이름 (title)"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
        />
        <input
          style={styles.input}
          placeholder="그룹/멤버 (선택, group_name)"
          value={newGroup}
          onChange={(e) => setNewGroup(e.target.value)}
        />
        <input
          style={styles.input}
          placeholder="이미지 URL (선택, image_url) 예: https://..."
          value={newImageUrl}
          onChange={(e) => setNewImageUrl(e.target.value)}
        />
        <button style={styles.btnPrimary} onClick={addCard}>
          추가
        </button>
      </div>

      {/* 검색/필터 */}
      <div style={styles.filterRow}>
        <input
          style={{ ...styles.input, flex: 1 }}
          placeholder="검색 (이름/그룹)"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select
          style={styles.select}
          value={filter}
          onChange={(e) => setFilter(e.target.value as any)}
        >
          <option value="all">전체</option>
          <option value="owned">보유만</option>
          <option value="missing">미보유만</option>
        </select>
      </div>

      {/* 카드 그리드 */}
      {loading ? (
        <p>불러오는 중...</p>
      ) : shown.length === 0 ? (
        <p style={{ marginTop: 16 }}>아직 카드가 없어요. 위에서 추가해보세요.</p>
      ) : (
        <div style={styles.grid}>
          {shown.map((c) => {
            const owned = c.owned ?? false;
            return (
              <div
                key={c.id}
                style={{
                  ...styles.card,
                  opacity: owned ? 1 : 0.55,
                }}
                onClick={() => toggleOwned(c)}
                title="클릭하면 보유/미보유 전환"
              >
                <div style={styles.thumb}>
                  {c.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={c.image_url}
                      alt={c.title}
                      style={styles.img}
                      loading="lazy"
                    />
                  ) : (
                    <div style={styles.noImg}>이미지 없음</div>
                  )}

                  <div style={styles.badge}>{owned ? "✅ 보유" : "⬜ 미보유"}</div>
                </div>

                <div style={styles.meta}>
                  <div style={styles.title}>{c.title}</div>
                  {c.group_name ? (
                    <div style={styles.group}>{c.group_name}</div>
                  ) : (
                    <div style={styles.groupDim}> </div>
                  )}
                </div>

                <button
                  style={styles.delBtn}
                  onClick={(e) => {
                    e.stopPropagation();
                    removeCard(c);
                  }}
                >
                  삭제
                </button>
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}

// 아주 간단한 토스트
function showToast(msg: string) {
  // 초보자용: alert 대신 짧게 콘솔 + 알림
  console.log(msg);
}

const styles: Record<string, React.CSSProperties> = {
  wrap: {
    maxWidth: 980,
    margin: "0 auto",
    padding: 24,
    fontFamily:
      'system-ui, -apple-system, Segoe UI, Roboto, "Noto Sans KR", Arial, sans-serif',
  },
  topRow: {
    display: "flex",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  h1: { fontSize: 34, margin: 0, fontWeight: 800 },
  sub: { marginTop: 8, marginBottom: 20, color: "#555" },

  authBox: {
    maxWidth: 520,
    border: "1px solid #e6e6e6",
    borderRadius: 16,
    padding: 16,
  },
  addBox: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr 1fr auto",
    gap: 10,
    alignItems: "center",
    marginBottom: 12,
  },
  filterRow: {
    display: "flex",
    gap: 10,
    alignItems: "center",
    marginBottom: 14,
  },

  input: {
    width: "100%",
    padding: "12px 12px",
    borderRadius: 12,
    border: "1px solid #ddd",
    outline: "none",
    fontSize: 14,
  },
  select: {
    padding: "12px 10px",
    borderRadius: 12,
    border: "1px solid #ddd",
    fontSize: 14,
  },
  row: { display: "flex", gap: 10, marginTop: 10 },

  btnPrimary: {
    padding: "12px 14px",
    borderRadius: 12,
    border: "none",
    background: "#111",
    color: "#fff",
    cursor: "pointer",
    fontWeight: 700,
  },
  btnGhost: {
    padding: "12px 14px",
    borderRadius: 12,
    border: "1px solid #ddd",
    background: "#fff",
    cursor: "pointer",
    fontWeight: 700,
  },

  err: { color: "crimson", marginTop: 10 },

  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
    gap: 14,
    marginTop: 10,
  },
  card: {
    border: "1px solid #e6e6e6",
    borderRadius: 18,
    overflow: "hidden",
    cursor: "pointer",
    position: "relative",
    background: "#fff",
  },
  thumb: { position: "relative", width: "100%", aspectRatio: "3 / 4" as any },
  img: { width: "100%", height: "100%", objectFit: "cover" },
  noImg: {
    width: "100%",
    height: "100%",
    display: "grid",
    placeItems: "center",
    background: "#f5f5f5",
    color: "#777",
  },
  badge: {
    position: "absolute",
    right: 10,
    top: 10,
    background: "rgba(0,0,0,0.72)",
    color: "#fff",
    padding: "6px 8px",
    borderRadius: 999,
    fontSize: 12,
    fontWeight: 800,
  },
  meta: { padding: 12 },
  title: { fontWeight: 800, fontSize: 16, marginBottom: 4 },
  group: { color: "#555", fontSize: 13 },
  groupDim: { height: 16 },
  delBtn: {
    position: "absolute",
    left: 10,
    bottom: 10,
    padding: "6px 10px",
    borderRadius: 999,
    border: "1px solid #ddd",
    background: "rgba(255,255,255,0.9)",
    cursor: "pointer",
    fontWeight: 700,
  },
};