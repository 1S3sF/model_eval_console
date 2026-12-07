'use client';
import { useEffect, useRef } from 'react';
import { Bot, MessageSquare, Plus, Send, Square, User, RotateCcw, LoaderCircle, PlugZap } from 'lucide-react';
import type { ChatSession } from '@/types/workbench';
import { MAX_CHAT_MESSAGE_LENGTH } from '@/core/chat';
import { Button } from './ui';
import { useWorkspace } from './workspace-provider';
import { ChatConnection } from './chat-connection';
import { useChatControls } from './use-chat-controls';
import s from './workspace.module.css';
import x from './extensions.module.css';
import h from './chat-header.module.css';

function ChatHistory({ selectedId, disabled, onSelect }: { selectedId?: string; disabled: boolean; onSelect: (session: ChatSession) => void }) {
  const { state } = useWorkspace();
  return <details className={`${s.panel} ${x.chatHistory}`}><summary>历史对话（{state.chats.length}）</summary>
    {state.chats.map(session => <button key={session.id} disabled={disabled} className={selectedId === session.id ? x.chatSelected : ''} onClick={() => onSelect(session)}>
      <MessageSquare size={14} /><div><strong>{session.title}</strong><small>{session.mode === 'live' ? '真实模型' : '演示'} · {session.model.name}</small></div></button>)}
    {!state.chats.length && <p>开始提问后，对话会保存在这里。</p>}</details>;
}

function MessageList({ session, sending, onPrompt }: { session?: ChatSession; sending: boolean; onPrompt: (text: string) => void }) {
  const messagesRef = useRef<HTMLDivElement>(null);
  useEffect(() => { const container = messagesRef.current; if (container) container.scrollTop = container.scrollHeight; }, [session?.messages.length, sending]);
  return <div ref={messagesRef} className={x.messages} aria-label="聊天消息" aria-live="polite">
    {!session?.messages.length && <div className={x.chatWelcome}><span><Bot size={31} /></span><h2>试试你的模型。</h2><p>点击右上角「接入模型」，填写地址后就能开始测试。</p>
      <div>{['介绍一下你的能力。', '遇到不确定的问题，你会怎么回答？'].map(prompt => <button key={prompt} onClick={() => onPrompt(prompt)}>{prompt}<span>↗</span></button>)}</div></div>}
    {session?.messages.map(message => <div key={message.id} className={`${x.message} ${message.role === 'user' ? x.userMessage : ''}`}><span>{message.role === 'user' ? <User size={16} /> : <Bot size={17} />}</span>
      <div><strong>{message.role === 'user' ? '你' : session.model.name}<small>{message.role === 'assistant' ? session.mode === 'live' ? '真实模型回答' : '演示回复' : ''}</small></strong><p>{message.content}</p></div></div>)}
    {sending && <div className={x.message}><span><Bot size={17} /></span><div><strong>正在等待模型回答</strong><p><LoaderCircle className={s.spin} size={17} /></p></div></div>}
  </div>;
}

export function ChatView() {
  const { chat, config, input, setInput, validation, connectionOpen, setConnectionOpen, applyConnection, sendQuestion, selectHistory, newChat } = useChatControls();
  return <><header className={h.header}>
    <div className={h.identity}><span className={h.icon}><MessageSquare size={25} strokeWidth={1.7} /></span><div><h1>模型聊天</h1><p>连接你的模型，用实际问题测试回答效果。</p></div></div>
    <div className={h.actions}><Button variant="secondary" disabled={chat.sending} onClick={newChat}><Plus size={18} />新建对话</Button>
      <Button disabled={chat.sending} onClick={() => setConnectionOpen(true)}><PlugZap size={18} />{config.mode === 'live' ? '更换模型' : '接入模型'}</Button></div>
  </header>
    <div className={x.chatGrid}><ChatHistory selectedId={chat.active?.id} disabled={chat.sending} onSelect={selectHistory} />
      <section className={`${s.panel} ${x.chatPanel}`}><header><span><span className={config.mode === 'live' && config.verified ? s.onlineDot : s.offlineDot} />{config.model.name || '自定义模型'}</span><span className={s.demoBadge}>{config.mode === 'live' ? config.verified ? '连接测试通过' : '已保存配置 · 未验证' : '演示模式'}</span></header>
        <MessageList session={chat.active} sending={chat.sending} onPrompt={setInput} />
        {(validation || chat.error) && <div role="alert" className={x.chatError}>{validation || chat.error}{chat.error && <button className={s.textLink} disabled={chat.sending} onClick={() => sendQuestion(true)}><RotateCcw size={12} />重试</button>}</div>}
        <form className={x.chatComposer} onSubmit={event => { event.preventDefault(); sendQuestion(); }}><textarea aria-label="聊天输入" placeholder="输入你的问题，Enter 发送，Shift + Enter 换行" maxLength={MAX_CHAT_MESSAGE_LENGTH} value={input} disabled={chat.sending} onChange={event => setInput(event.target.value)}
          onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); sendQuestion(); } }} />
          <div><span>{config.mode === 'live' ? '直接调用你配置的模型接口' : '演示回复不代表实际训练效果'}</span>{chat.sending ? <Button type="button" variant="secondary" onClick={chat.stop}><Square size={13} />停止</Button>
            : <Button type="submit" disabled={!input.trim()}><Send size={14} />发送</Button>}</div></form>
      </section></div>
    {connectionOpen && <ChatConnection config={config} onApply={applyConnection} onClose={() => setConnectionOpen(false)} />}
  </>;
}
