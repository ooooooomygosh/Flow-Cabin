import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Button, Dialog, Icon, IconButton, Slider, Switch, Tabs, cx } from '../ui/index.tsx';
import { ambience } from '../ambience/index.ts';
import { bridge, isDesktop } from '../bridge/index.ts';
import { library } from '../library/index.tsx';
import { toast } from '../lib/bus.ts';
import { dayTitle, dayKey } from '../lib/format.ts';
import { flushAll } from '../lib/persist.ts';
import { NAME, outside, pets } from '../mini/pets.ts';
import type { Size, Who } from '../mini/shape.ts';
import { STYLES, scene } from '../scene/state.ts';
import { ART } from '../stage/art.ts';
import type { Account, BackupInfo, LibrarySnapshot, OnlineSource, Quality, UpdateState } from '../shared/types.ts';
import { CREDITS, HOME, LICENCE } from './credits.ts';
import { packed, putIn } from './photos.ts';
import { StylePicture, paintIn, settle } from './pictures.tsx';
import { canStayAwake, startOver } from './start.ts';
import { FADE_MOST, settings } from './store.ts';

export function SettingsPage() {
  return (
    <div className="set scroll"><div className="set-in">
      <h1 className="serif">设置</h1>
      <Picture /><Animals /><Listen />{bridge.music.sources.length > 0 && <Accounts />}<Folders /><House /><Data /><About />
    </div></div>
  );
}
/** `lead` stands above the heading, over the whole width. */
function Group({ name, lead, children }: { name: string; lead?: ReactNode; children: ReactNode }) { return <section className="set-group">{lead}<h2 className="serif">{name}</h2><div className="set-rows">{children}</div></section>; }
function Row({ label, note, children }: { label: ReactNode; note?: ReactNode; children?: ReactNode }) { return <div className="set-row"><div className="set-label"><b>{label}</b>{note && <span>{note}</span>}</div><div className="set-control">{children}</div></div>; }
/** What went wrong, in the words of whoever knows, with a plain fallback. */
const why = (e: unknown, plain: string) => { const m = (e as Error)?.message; return m && /[\u4e00-\u9fff]/.test(m) ? m : plain; };

// ---- 听 ----
const loud = (v: number) => (v < .02 ? '没有' : v < .35 ? '很轻' : v < .75 ? '刚好' : '清楚');
const vinylName = (v: number) => (v < .02 ? '干净' : v < .35 ? '淡淡的' : v < .7 ? '有年头' : '旧唱片');
function Listen() {
  const s = settings.use(), a = ambience.use((x) => ({ vinyl: x.vinyl, effects: x.effects }));
  return (
    <Group name="听">
      {bridge.music.sources.length > 0 && <Row label="在线音质"><Tabs<Quality> value={s.quality} items={[{ id: 'standard', label: '标准' }, { id: 'high', label: '高' }, { id: 'lossless', label: '无损' }]} onChange={(quality) => settings.set({ quality })} /></Row>}
      <Row label="淡入淡出" note="同一张专辑总是连着放"><Level value={s.crossfade / FADE_MOST} label="淡入淡出" step={1 / FADE_MOST} say={() => (s.crossfade ? `${s.crossfade} 秒` : '不淡')} onInput={(v) => settings.set({ crossfade: Math.round(v * FADE_MOST) })} /></Row>
      <Row label="音量均衡"><Switch label="音量均衡" on={s.level} onChange={(level) => settings.set({ level })} /></Row>
      <Row label="放唱片的动作"><Switch label="放唱片的动作" on={s.ritual} onChange={(ritual) => settings.set({ ritual })} /></Row>
      <Row label="炒豆声"><Level value={a.vinyl} label="炒豆声" say={vinylName} onInput={(v) => ambience.set({ vinyl: Math.round(v * 100) / 100 })} /></Row>
      <Row label="落针和翻页的声音"><Level value={a.effects} label="落针和翻页的声音" say={loud} onInput={(v) => ambience.set({ effects: Math.round(v * 100) / 100 })} /></Row>
    </Group>
  );
}
function Level({ value, label, say, onInput, step = .05 }: { value: number; label: string; say: (v: number) => string; onInput: (v: number) => void; step?: number }) { return <div className="set-level"><span className="num">{say(value)}</span><Slider always label={label} value={value} step={step} onInput={onInput} text={say} /></div>; }

// ---- 账号 ----
const SOURCE: Record<OnlineSource, string> = { qq: 'QQ 音乐', netease: '网易云音乐' };
function Accounts() {
  const [list, setList] = useState<Account[] | null>(null), [bad, setBad] = useState(''), [busy, setBusy] = useState<OnlineSource | null>(null), alive = useRef(true);
  const load = () => { setBad(''); bridge.music.accounts().then((l) => { if (alive.current) setList(l); }, (e) => { if (alive.current) setBad(why(e, '账号状态没有读出来')); }); };
  useEffect(() => { alive.current = true; load(); return () => { alive.current = false; }; }, []);
  const run = async (source: OnlineSource, job: () => Promise<Account>, fail: string) => {
    if (busy) return; setBusy(source);
    try { const a = await job(); if (alive.current) setList((l) => [...(l ?? []).filter((x) => x.source !== source), a]); if (a.signedIn) toast(`${SOURCE[source]}登录好了`); } catch (e) { if ((e as { code?: string }).code !== 'cancelled') toast(why(e, fail)); }
    if (alive.current) setBusy(null);
  };
  return (
    <Group name="账号">
      {bridge.music.sources.map((source) => {
        const a = list?.find((x) => x.source === source), on = a?.signedIn && !a.expired;
        return (
          <div className="set-row set-account" key={source}>
            <Avatar src={a?.signedIn || a?.expired ? a.avatar : undefined} />
            <div className="set-label"><b>{SOURCE[source]}</b><span className={cx('clip', a?.expired && busy !== source && 'warn')}>{bad && !list ? bad : !list ? '　' : on ? <span className="set-who"><span className="clip">{a!.name ?? '已登录'}</span>{a!.vip && <em>会员</em>}</span> : busy === source ? '在打开的窗口里登录' : a?.expired ? `${a.name ? `${a.name}，` : ''}登录过期了` : '登录后能搜歌、听歌、看收藏'}</span></div>
            <div className="set-control">{bad && !list ? <Button kind="quiet" onClick={load}>再试一次</Button> : list && <>
              {(on || a?.expired) && <Button kind="quiet" disabled={!!busy} onClick={() => void run(source, () => bridge.music.logout(source), '没有退出成功')}>退出</Button>}
              {!on && <Button disabled={!!busy} onClick={() => void run(source, () => bridge.music.login(source), '没有登录成功')}>{busy === source ? '等着登录' : a?.expired ? '重新登录' : '登录'}</Button>}</>}</div>
          </div>
        );
      })}
    </Group>
  );
}
function Avatar({ src }: { src?: string }) { const [bad, setBad] = useState(false); useEffect(() => setBad(false), [src]); return <div className="set-avatar">{src && !bad ? <img src={src} alt="" referrerPolicy="no-referrer" draggable={false} onError={() => setBad(true)} /> : <Icon name="person" size={20} />}</div>; }

// ---- 音乐文件夹 ----
const tail = (p: string) => p.split(/[\\/]/).filter(Boolean).at(-1) ?? p;
function Folders() {
  const s = library.use((l) => l.local), [ask, setAsk] = useState<string | null>(null), [busy, setBusy] = useState(false), p = s.progress;
  const total = s.folders.length === 1 && !s.scanning ? s.tracks.length : null; // the snapshot does not say which folder a song is in
  const run = async (job: () => Promise<LibrarySnapshot | null>, fail: string) => { if (busy) return; setBusy(true); try { const local = await job(); if (local) library.set({ local }); } catch (e) { toast(why(e, fail)); } setBusy(false); };
  return (
    <Group name="音乐文件夹">
      {s.folders.map((f) => { const away = s.missing?.includes(f); return <div className="set-row set-folder" key={f}><Icon name="folder" size={20} /><div className="set-label"><b className="clip">{tail(f)}</b>{f !== tail(f) && <span className="clip" title={f}>{f}</span>}</div><div className="set-control">{away ? <><span className="faint">没有接上</span>{bridge.library.moveFolder && <Button kind="quiet" disabled={busy || s.scanning} onClick={() => void run(() => bridge.library.moveFolder!(f), '没有换成功')}>搬到哪里了</Button>}</> : total != null && <span className="num faint">{total} 首</span>}<IconButton icon="close" label={`移除「${tail(f)}」`} size={16} disabled={busy} onClick={() => setAsk(f)} /></div></div>; })}
      {!s.folders.length && <p className="set-none">还没有文件夹。{isDesktop ? '添加一个，或者把它拖进窗口。' : '选一个，或者把音乐拖进来，会存在这个浏览器里。'}</p>}
      <div className="set-actions"><Button icon="plus" disabled={busy || s.scanning} onClick={() => void run(() => bridge.library.addFolder(), '文件夹没有加进来')}>添加文件夹</Button>{s.folders.length > 0 && <Button kind="quiet" icon="refresh" disabled={busy || s.scanning} onClick={() => void run(() => bridge.library.rescan(), '没有扫描成功')}>重新扫描</Button>}
        {s.scanning && <span className="set-scan num" role="status">{p?.total ? `${p.done} / ${p.total}` : '正在找歌'}<i><b style={{ transform: `scaleX(${p?.total ? p.done / p.total : 0})` }} /></i></span>}</div>
      {ask && <Dialog title={`移除「${tail(ask)}」`} width={420} onClose={() => setAsk(null)}><p className="set-say">{isDesktop ? '这里面的歌会从唱片架上拿走。文件还在原处，不会删。' : '这里面的歌会从浏览器里删掉。电脑上的原文件不受影响。'}</p><div className="set-answer"><Button kind="quiet" onClick={() => setAsk(null)}>算了</Button><Button kind="main" onClick={() => { const f = ask; setAsk(null); void run(() => bridge.library.removeFolder(f), '没有移除成功'); }}>移除</Button></div></Dialog>}
    </Group>
  );
}

// ---- 画面 ----
function Picture() {
  const s = scene.use((x) => ({ style: x.style, fine: x.fps === 30 ? 'low' as const : x.quality })), subtitle = settings.use((x) => x.subtitle), [full, setFull] = useState(!!document.fullscreenElement);
  useEffect(() => bridge.window.onFullscreen(setFull), []); useEffect(() => settle, []);
  const other = (e: KeyboardEvent<HTMLDivElement>) => { if (!e.key.startsWith('Arrow')) return; e.preventDefault(); e.stopPropagation(); const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1, i = (STYLES.findIndex((x) => x.id === s.style) + d + STYLES.length) % STYLES.length; void paintIn(STYLES[i].id); (e.currentTarget.children[i] as HTMLElement).focus(); };
  return (
    <Group name="画面" lead={<div className="set-styles" role="radiogroup" aria-label="画风" onKeyDown={other}>{STYLES.map(({ id, name }) => <button key={id} type="button" role="radio" aria-checked={s.style === id} tabIndex={s.style === id ? 0 : -1} className={cx(s.style === id && 'on')} onClick={() => void paintIn(id)}><StylePicture id={id} /><b>{name}</b></button>)}</div>}>
      <Row label="清晰度"><Tabs value={s.fine} items={[{ id: 'auto', label: '自动' }, { id: 'high', label: '清楚' }, { id: 'low', label: '省电' }]} onChange={(quality) => scene.set({ quality, fps: quality === 'low' ? 30 : 60 })} /></Row>
      <Row label="房间里的歌词"><Switch label="房间里的歌词" on={subtitle} onChange={(v) => settings.set({ subtitle: v })} /></Row>
      <Row label="全屏"><Button onClick={() => bridge.window.fullscreen(!full)}>{full ? '退出' : '打开'}</Button></Row>
    </Group>
  );
}

// ---- 桌宠 ----
const WHO: Who[] = ['cat', 'dog', 'both'], SIZES: { id: Size; label: string }[] = [{ id: 's', label: '小' }, { id: 'm', label: '中' }, { id: 'l', label: '大' }];
function Animals() {
  const p = pets.use(), out = outside.use((o) => o.on), style = scene.use((x) => x.style), sit = (who: 'cat' | 'dog') => <i key={who} style={{ backgroundImage: `url(${ART}/pet/${who}-${style}/sit.webp)` }} />;
  const other = (e: KeyboardEvent<HTMLDivElement>) => { if (!e.key.startsWith('Arrow')) return; e.preventDefault(); e.stopPropagation(); const i = (WHO.indexOf(p.who) + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1) + WHO.length) % WHO.length; pets.set({ who: WHO[i] }); (e.currentTarget.children[i] as HTMLElement).focus(); };
  return (
    <Group name="桌宠">
      <div className="set-pets" role="radiogroup" aria-label="谁在桌面上" onKeyDown={other}>{WHO.map((who) => <button key={who} type="button" role="radio" aria-checked={p.who === who} tabIndex={p.who === who ? 0 : -1} className={cx(p.who === who && 'on')} onClick={() => pets.set({ who })}><span>{who === 'both' ? [sit('cat'), sit('dog')] : sit(who)}</span><b>{NAME[who]}</b></button>)}</div>
      <Row label="大小"><Tabs value={p.size} items={SIZES} onChange={(size) => pets.set({ size })} /></Row>
      <Row label="歌词和时间" note={p.card ? '一直在脚下的卡片上' : '指过去才出来'}><Switch label="一直带着歌词和时间" on={p.card} onChange={(card) => pets.set({ card })} /></Row>
      <Row label={out ? '在桌面上' : '在家里'}><Button onClick={() => bridge.window.mini(!out)}>{out ? '叫回来' : '放出去'}</Button></Row>
    </Group>
  );
}

// ---- 小屋 ----
/** What src/app/keys.ts listens for. */
const MOD = bridge.platform === 'mac' || (bridge.platform === 'web' && navigator.platform.startsWith('Mac')) ? '⌘' : 'Ctrl';
const KEYS = [['空格', '播放，暂停'], ['← →', '退后、前进 5 秒'], ['↑ ↓', '音量'], [`${MOD} ← →`, '上一首，下一首'], ['M', '静音'], [`${MOD} F`, '找歌'], ['Q', '接下来'],
  ['1 到 9', '九间房，和顶上一样的顺序'], ['C', '拍一张'], ['0 或 H', '小屋，再按回到房间'], ['L', '去听歌，再按回来'], ['T', '专注'], ['F', '全屏'], [`${MOD} ,`, '设置'], ['Esc', '收起，返回'], ['← →', '在屋顶一天天走，在小屋选房间']];
function House() {
  const s = settings.use((x) => ({ keepAwake: x.keepAwake, closeToTray: x.closeToTray })), [auto, setAuto] = useState<boolean | null>(null);
  useEffect(() => { let on = true; if (isDesktop) bridge.app.autostart().then((v) => { if (on) setAuto(v); }, () => {}); return () => { on = false; }; }, []);
  const start = (v: boolean) => { setAuto(v); bridge.app.autostart(v).then((real) => { setAuto(real); if (real !== v) toast('系统没有答应，去系统设置的登录项里看看'); }, () => { setAuto(!v); toast('没有改成，去系统设置的登录项里看看'); }); };
  return (
    <Group name="小屋">
      {isDesktop && bridge.platform !== 'linux' && <Row label="开机启动"><Switch label="开机启动" on={auto ?? false} onChange={start} /></Row>}
      {canStayAwake && <Row label="播放时不休眠"><Switch label="播放时不休眠" on={s.keepAwake} onChange={(keepAwake) => settings.set({ keepAwake })} /></Row>}
      {/* On a Mac a closed window always leaves the app running, so there is nothing to choose. */}
      {isDesktop && bridge.platform !== 'mac' && <Row label="关窗后留在托盘"><Switch label="关窗后继续" on={s.closeToTray} onChange={(closeToTray) => settings.set({ closeToTray })} /></Row>}
      <div className="set-keys"><b>键盘</b><dl>{KEYS.map(([key, what]) => <div key={what}><dt>{key}</dt><dd>{what}</dd></div>)}</dl></div>
    </Group>
  );
}

// ---- 数据 ----
const REASON: Record<BackupInfo['reason'], string> = { daily: '每天自动', upgrade: '更新前', 'before-restore': '恢复前', v3: '旧版搬来的' };
const size = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1)} MB`);
const when = (t: number) => { const d = new Date(t), k = dayKey(t), hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; return `${k === dayKey() ? '今天' : k === dayKey(Date.now() - 864e5) ? '昨天' : dayTitle(k).split(' 星期')[0]} ${hm}`; };
function Data() {
  const [list, setList] = useState<BackupInfo[] | null>(null), [all, setAll] = useState(false), [ask, setAsk] = useState<BackupInfo | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => { let on = true; bridge.store.backups().then((l) => { if (on) setList([...l].sort((a, b) => b.at - a.at)); }, () => { if (on) setList([]); }); return () => { on = false; }; }, []);
  /** Whatever is still waiting to be saved belongs in the copy made before the change. */
  const run = async (job: () => Promise<void>, fail: string) => { if (busy) return; setBusy(true); try { flushAll(); await job(); } catch (e) { toast(why(e, fail)); } setBusy(false); };
  const shown = all ? list : list?.slice(0, 3);
  return (
    <Group name="数据">
      <p className="set-none">所有东西都只存在这台电脑上。</p>
      {shown?.map((b) => <div className="set-row set-backup" key={b.id}><div className="set-label"><b className="num">{when(b.at)}</b></div><span className="faint">{REASON[b.reason]}</span><span className="faint num">{size(b.bytes)}</span><Button kind="quiet" disabled={busy} onClick={() => setAsk(b)}>恢复</Button></div>)}
      {list && !list.length && <p className="set-none faint">第一份备份会在今天之内存好。</p>}
      <div className="set-actions"><Button icon="download" disabled={busy} onClick={() => void run(async () => { const { photos, left } = await packed(); if (await bridge.store.exportAll(photos)) toast(!left ? '导出好了' : left === Infinity ? '导出好了，照片没能放进去' : `导出好了，最早的 ${left} 张照片没放进去`); }, '没有导出成功')}>导出</Button><Button kind="quiet" disabled={busy} onClick={() => void run(() => startOver('导入好了，之前的内容另存了一份备份', async () => { const got = await bridge.store.importAll(); if (!got) return false; const lost = await putIn(got.photos); return !lost || `导入好了，有 ${lost} 张照片没存下来`; }), '没有导入成功')}>导入</Button>{!all && list && list.length > 3 && <Button kind="quiet" onClick={() => setAll(true)}>全部 {list.length} 份备份</Button>}</div>
      {ask && <Dialog title={`回到${when(ask.at)}`} width={420} onClose={() => { if (!busy) setAsk(null); }}><p className="set-say">歌单、喜欢、日子和设置都会变回那时的样子。现在的内容会先另存一份备份。</p><div className="set-answer"><Button kind="quiet" disabled={busy} onClick={() => setAsk(null)}>算了</Button><Button kind="main" disabled={busy} onClick={() => void run(() => startOver(`已经回到${when(ask.at)}`, () => bridge.store.restore(ask.id)), '没有恢复成功，现在的内容没有动')}>恢复</Button></div></Dialog>}
    </Group>
  );
}

// ---- 关于 ----
function About() {
  const [u, setU] = useState<UpdateState>({ status: 'idle' }), [notes, setNotes] = useState(false), cabin = library.use((l) => l.cabin);
  useEffect(() => { let on = true; const off = bridge.app.update.onState((s) => setU(s)); bridge.app.update.state().then((s) => { if (on) setU(s); }, () => {}); return () => { on = false; off(); }; }, []);
  const check = () => { setU({ status: 'checking' }); bridge.app.update.check().then(setU, (e) => setU({ status: 'error', message: why(e, '没有查到，看看网络') })); }, install = () => { bridge.app.update.install().catch((e) => setU((s) => ({ ...s, status: 'error', message: why(e, '更新没有装上') }))); };
  const text: Record<UpdateState['status'], string> = { idle: u.message ?? '', checking: '正在看有没有新版本', current: u.message ?? '已经是最新的', available: `有新版本 ${u.version ?? ''}${u.message ? `，${u.message}` : ''}`, downloading: `正在下载 ${u.version ?? ''}　${Math.round((u.progress ?? 0) * 100)}%`, ready: `${u.version ?? '新版本'} 下好了，重新打开就换上`, error: u.message ?? '没有查到，看看网络' };
  const music = cabin.filter((a) => a.credit).map((a) => ({ name: a.title, by: a.credit!.text, url: a.credit!.url }));
  return (
    <Group name="关于">
      <div className="set-row"><div className="set-label"><b>心流小屋 <span className="num">{bridge.version}</span></b>{text[u.status] && <span role="status" className={cx(u.status === 'error' && 'warn')}>{text[u.status]}</span>}</div>
        {isDesktop && <div className="set-control">{u.notes && (u.status === 'available' || u.status === 'ready') && <Button kind="quiet" onClick={() => setNotes(true)}>改了什么</Button>}{u.status === 'available' ? <Button kind="main" onClick={install}>{u.message ? '去下载' : '下载'}</Button> : u.status === 'ready' ? <Button kind="main" onClick={install}>重新打开</Button> : <Button disabled={u.status === 'checking' || u.status === 'downloading'} onClick={check}>检查更新</Button>}</div>}
        {u.status === 'downloading' && <i className="set-load"><b style={{ transform: `scaleX(${u.progress ?? 0})` }} /></i>}</div>
      <div className="set-credits">{[...(music.length ? [{ name: '音乐', items: music }] : []), ...CREDITS].map((g) => <div key={g.name}><h3>{g.name}</h3><ul>{g.items.map((i) => <li key={i.name}>{i.url ? <Link to={i.url}>{i.name}</Link> : <b>{i.name}</b>}<span>{i.by}</span></li>)}</ul></div>)}</div>
      <div className="set-links"><Link to={HOME}>项目主页</Link><Link to={`${HOME}/issues`}>说说哪里不好用</Link><Link to={LICENCE}>GPL-3.0 许可证</Link></div>
      {notes && <Dialog title={`${u.version ?? '新版本'} 改了什么`} width={560} onClose={() => setNotes(false)}><p className="set-notes">{u.notes!.replace(/^#+\s*/gm, '').replace(/\*\*(.+?)\*\*/g, '$1').replace(/^\s*[-*]\s+/gm, '· ')}</p></Dialog>}
    </Group>
  );
}
function Link({ to, children }: { to: string; children: ReactNode }) { return <button type="button" role="link" className="set-link" title={to} onClick={() => bridge.app.openExternal(to)}>{children}</button>; }
