import Link from 'next/link';

export default function NotFound() {
  return <section style={{ padding: '80px 24px', textAlign: 'center' }}><h1>这个页面尚未存在</h1>
    <p style={{ margin: '16px 0 24px', color: '#8991a1' }}>可以返回工作台，继续管理数据与模型评测。</p>
    <Link href="/dashboard" style={{ color: '#4263eb' }}>返回工作台 →</Link></section>;
}
