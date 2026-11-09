import { useEffect, useState } from 'react';
import { APP_NAME, AVATARS, type AvatarId } from '../config';
import { Avatar } from '../components/Avatar';
import { RecoveryCode } from '../components/RecoveryCode';
import { deviceCount, forgetOtherDevices, gate, gateMessage, updateGoalTitle, updateProfile, type Couple } from '../lib/api';
import { notifyChange } from '../lib/live';

export function Profile({ couple }: { couple: Couple }) {
  const { me, partner } = couple;
  const myGoal = couple.goals.find((g) => g.owner_id === me.id && g.active);

  const [nickname, setNickname] = useState(me.nickname);
  const [avatarId, setAvatarId] = useState<AvatarId>(me.avatar_id);
  const [goalTitle, setGoalTitle] = useState(myGoal?.title ?? '');
  const [saved, setSaved] = useState('');
  const [busy, setBusy] = useState(false);

  const dirty = nickname.trim() !== me.nickname || avatarId !== me.avatar_id ||
    (myGoal && goalTitle.trim() !== myGoal.title);

  const save = async () => {
    if (!nickname.trim() || (myGoal && !goalTitle.trim())) return;
    setBusy(true);
    setSaved('');
    try {
      await updateProfile(me.id, { nickname: nickname.trim(), avatar_id: avatarId });
      if (myGoal && goalTitle.trim() !== myGoal.title) await updateGoalTitle(myGoal.id, goalTitle.trim());
      setSaved('저장했어요!');
      notifyChange();
    } catch {
      setSaved('저장하지 못했어요. 다시 시도해 줘.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="screen with-nav">
      <h2 className="title-sm">🦖 내 프로필</h2>

      <section className="card stack">
        <div className="row">
          <Avatar id={avatarId} size={84} />
          <label className="field grow">
            <span>별명</span>
            <input value={nickname} onChange={(e) => setNickname(e.target.value)} maxLength={12} />
          </label>
        </div>
        <fieldset className="field">
          <legend>캐릭터</legend>
          <div className="avatar-grid">
            {AVATARS.map((a) => (
              <button type="button" key={a.id} className={`avatar-pick ${avatarId === a.id ? 'on' : ''}`}
                onClick={() => setAvatarId(a.id)} aria-pressed={avatarId === a.id} aria-label={a.label}>
                <Avatar id={a.id} size={60} />
                <small>{a.label}</small>
              </button>
            ))}
          </div>
        </fieldset>
        <label className="field">
          <span>내 목표</span>
          <input value={goalTitle} onChange={(e) => setGoalTitle(e.target.value)} maxLength={30} disabled={!myGoal} />
        </label>
        <div className="row end">
          {saved && <small className="muted grow">{saved}</small>}
          <button className="btn primary" disabled={!dirty || busy} onClick={save}>{busy ? '저장 중…' : '저장하기'}</button>
        </div>
      </section>

      <section className="card">
        <h3 className="section-title">💑 우리</h3>
        <div className="row">
          <Avatar id={me.avatar_id} size={44} /> <b>{me.nickname}</b>
          <span className="heart">♥</span>
          {partner ? <><Avatar id={partner.avatar_id} size={44} /> <b>{partner.nickname}</b></> : <span className="muted">기다리는 중…</span>}
        </div>
      </section>

      <SessionSafety />

      <p className="footer-note">{APP_NAME} · 둘만의 작은 공간</p>
    </main>
  );
}

function SessionSafety() {
  const [devices, setDevices] = useState<number | null>(null);
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { deviceCount().then(setDevices).catch(() => setDevices(null)); }, []);

  const rotate = async () => {
    if (!confirm('새 복구 코드를 만들까요? 이전 코드는 더 이상 쓸 수 없어요.')) return;
    setBusy(true);
    setMsg('');
    try {
      setCode((await gate({ action: 'rotate' })).recoveryCode);
    } catch (e) {
      setMsg(gateMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const forget = async () => {
    if (!confirm('지금 이 기기만 남기고 다른 기기의 연결을 끊을까요?')) return;
    setBusy(true);
    try {
      const n = await forgetOtherDevices();
      setMsg(n ? `다른 기기 ${n}대의 연결을 끊었어요.` : '다른 기기는 없었어요.');
      setDevices(1);
    } catch {
      setMsg('잠시 문제가 생겼어요.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card stack">
      <h3 className="section-title">🔐 안전한 접속</h3>
      <p className="muted small">
        이 기기는 자동으로 들어와요. 휴대폰을 바꾸거나 브라우저 데이터를 지웠을 때는 <b>복구 코드</b>로 돌아올 수 있어요.
        복구 코드를 잃어버렸다면 지금 새로 만들어 저장해 둬.
      </p>
      {code && <><p className="small">새 복구 코드 (한 번만 보여 줘요):</p><RecoveryCode code={code} /></>}
      <button className="btn ghost" onClick={rotate} disabled={busy}>새 복구 코드 만들기</button>
      {devices !== null && devices > 1 && (
        <>
          <p className="small">내 프로필에 연결된 기기: <b>{devices}대</b></p>
          <button className="btn ghost" onClick={forget} disabled={busy}>다른 기기 연결 끊기</button>
        </>
      )}
      {msg && <p className="small">{msg}</p>}
    </section>
  );
}
