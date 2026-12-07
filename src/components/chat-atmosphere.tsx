'use client';
import { useEffect, useState, type CSSProperties } from 'react';
import a from './chat-atmosphere.module.css';

const SCENES = [['cat', '小猫陪伴'], ['dog', '小狗伙伴'], ['snow', '雪夜来信'], ['bagua', '八卦小签'], ['wood', '木鱼静心']] as const;
const FORTUNES = ['放慢一点，也是在前进。', '给今天留一个小小的惊喜。', '答案或许藏在一次新的尝试里。', '先做眼前的一件小事。'];
type Scene = typeof SCENES[number][0];

function useAmbientMusic() {
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const context = new AudioContext();
    let step = 0;
    const playTone = () => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = [261.63, 329.63, 392, 440, 523.25][step++ % 5];
      gain.gain.setValueAtTime(0, context.currentTime);
      gain.gain.linearRampToValueAtTime(0.035, context.currentTime + 0.3);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 2.7);
      oscillator.connect(gain); gain.connect(context.destination);
      oscillator.start(); oscillator.stop(context.currentTime + 3);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
    };
    void context.resume().catch(() => setPlaying(false));
    playTone();
    const interval = window.setInterval(playTone, 1600);
    const pauseWhenHidden = () => { if (document.hidden) setPlaying(false); };
    document.addEventListener('visibilitychange', pauseWhenHidden);
    return () => { clearInterval(interval); document.removeEventListener('visibilitychange', pauseWhenHidden); void context.close(); };
  }, [playing]);
  return { playing, toggleMusic: () => setPlaying(value => !value) };
}

function Pet({ dog }: { dog: boolean }) {
  return <svg viewBox="0 0 200 150" aria-hidden="true"><ellipse cx="100" cy="134" rx="65" ry="8" fill="#36554b" opacity=".08" />
    <path className={a.tail} d="M143 114 Q187 77 175 116 Q170 136 142 127" fill="none" stroke={dog ? '#c78c5a' : '#d2b8a0'} strokeWidth="14" strokeLinecap="round" />
    <ellipse cx="100" cy="107" rx="45" ry="27" fill={dog ? '#d7a575' : '#ead7c2'} />
    <path d={dog ? 'M55 56 Q25 42 39 96 L67 83 M132 56 Q166 42 158 96 L130 82' : 'M56 64 L54 27 L85 48 M117 48 L148 27 L145 68'} fill={dog ? '#b57c50' : '#d2b8a0'} />
    <ellipse cx="100" cy="74" rx="48" ry="36" fill={dog ? '#e7bf94' : '#f1e2d1'} />
    <g className={a.eyes} fill="#3d4e46"><ellipse cx="82" cy="72" rx="3" ry="4" /><ellipse cx="119" cy="72" rx="3" ry="4" /></g>
    <path d="M96 83 L104 83 L100 88 Z" fill="#b27777" /><path d="M100 88 Q91 97 87 88 M100 88 Q109 97 113 88" stroke="#73665d" strokeWidth="2" fill="none" />
    <ellipse cx="77" cy="125" rx="17" ry="9" fill="#f1e2d1" /><ellipse cx="121" cy="125" rx="17" ry="9" fill="#f1e2d1" />
  </svg>;
}

function SceneCompanion({ scene }: { scene: Scene }) {
  const [count, setCount] = useState(0);
  const [fortune, setFortune] = useState('心有所问，慢慢有回响。');
  function interact() {
    setCount(value => value + 1);
    if (scene === 'bagua') setFortune(FORTUNES[Math.floor(Math.random() * FORTUNES.length)]);
  }
  const label = scene === 'wood' ? '敲一敲木鱼' : scene === 'bagua' ? '抽一支小签' : scene === 'snow' ? '收集一片雪花' : '摸摸伙伴';
  return <div className={a.companion}><button className={a.art} onClick={interact} aria-label={label}>
    {scene === 'cat' || scene === 'dog' ? <Pet dog={scene === 'dog'} /> : scene === 'bagua' ? <span className={a.bagua}>☯<i>☰　☱　☲　☳<br />☴　☵　☶　☷</i></span> : scene === 'wood' ? <span className={a.wood}>◡<i /></span> : <span className={a.crystal}>❄</span>}
    {count > 0 && <span key={count} className={a.feedback}>{scene === 'wood' ? '+1' : scene === 'bagua' ? '✧' : '♡'}</span>}
  </button><div><strong>{scene === 'bagua' ? fortune : scene === 'wood' ? `静心一刻 · 已敲 ${count} 次` : count ? scene === 'snow' ? `收集了 ${count} 片雪花` : '有你陪着，真好。' : '留一点轻松，给此刻的对话。'}</strong><p>{label}{scene === 'bagua' ? ' · 仅供娱乐' : ' · 不影响模型回答'}</p></div></div>;
}

export function ChatAtmosphere() {
  const [scene, setScene] = useState<Scene>('cat');
  const [animated, setAnimated] = useState(true);
  const { playing, toggleMusic } = useAmbientMusic();
  return <section className={a.atmosphere} data-scene={scene} data-animated={animated} aria-label="聊天氛围">
    {scene === 'snow' && <div className={a.snow} aria-hidden="true">{Array.from({ length: 16 }, (_, index) => <i key={index} style={{ '--left': `${index * 6.4}%`, '--delay': `${-index * 0.8}s`, '--duration': `${6 + index % 5}s` } as CSSProperties}>❄</i>)}</div>}
    <div className={a.toolbar}><div className={a.choices} aria-label="选择聊天场景">{SCENES.map(([value, label]) => <button key={value} aria-pressed={scene === value} onClick={() => setScene(value)}>{label}</button>)}</div>
      <div className={a.options}><button aria-pressed={playing} onClick={toggleMusic}>{playing ? '♫ 关闭音乐' : '♫ 轻音乐'}</button><button aria-pressed={animated} onClick={() => setAnimated(value => !value)}>{animated ? '暂停动效' : '开启动效'}</button></div></div>
    <SceneCompanion key={scene} scene={scene} />
  </section>;
}
