import { ImageResponse } from 'next/og';

export const alt = 'AL Workers — Your Digital Task Workspace';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    <div style={{ display: 'flex', width: '100%', height: '100%', position: 'relative', overflow: 'hidden', background: 'linear-gradient(128deg,#061327 0%,#0b2344 55%,#09283f 100%)', color: '#f8fafc', fontFamily: 'Arial, sans-serif', padding: '54px 62px' }}>
      <div style={{ display: 'flex', position: 'absolute', inset: 0, opacity: 0.22, backgroundImage: 'linear-gradient(rgba(96,165,250,.18) 1px,transparent 1px),linear-gradient(90deg,rgba(96,165,250,.18) 1px,transparent 1px)', backgroundSize: '34px 34px' }} />
      <div style={{ display: 'flex', position: 'absolute', width: 620, height: 620, right: -160, top: -330, borderRadius: 999, background: 'radial-gradient(circle,rgba(34,211,238,.30),transparent 68%)' }} />
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', width: '46%', zIndex: 2 }}>
        <div style={{ display: 'flex', fontSize: 15, fontWeight: 800, letterSpacing: 3, color: '#67e8f9', marginBottom: 24 }}>ONLINE MICROTASK MARKETPLACE</div>
        <div style={{ display: 'flex', fontSize: 64, fontWeight: 900, lineHeight: 1.04, letterSpacing: -2 }}>AL Workers</div>
        <div style={{ display: 'flex', width: 330, height: 5, borderRadius: 20, marginTop: 25, background: 'linear-gradient(90deg,#22d3ee,#2563eb,transparent)' }} />
        <div style={{ display: 'flex', fontSize: 32, fontWeight: 800, marginTop: 20, color: '#67e8f9' }}>Your Digital</div>
        <div style={{ display: 'flex', fontSize: 32, fontWeight: 800, color: '#38bdf8' }}>Task Workspace</div>
        <div style={{ display: 'flex', fontSize: 17, lineHeight: 1.45, marginTop: 19, color: '#bfdbfe', maxWidth: 430 }}>A clear workspace for task publishing, proof submission and review.</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', width: '54%', paddingLeft: 26, zIndex: 2 }}>
        <div style={{ display: 'flex', flexDirection: 'column', width: '100%', border: '1px solid rgba(125,211,252,.48)', borderRadius: 22, padding: 22, background: 'linear-gradient(145deg,rgba(14,42,79,.96),rgba(5,17,37,.96))', boxShadow: '0 18px 55px rgba(0,0,0,.38)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, borderBottom: '1px solid rgba(191,219,254,.14)', paddingBottom: 16 }}>
            <div style={{ display: 'flex', width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 12, background: 'linear-gradient(135deg,#22d3ee,#2563eb)', color: '#06172c', fontSize: 15, fontWeight: 900 }}>AL</div>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', fontSize: 17, fontWeight: 800 }}>Task workspace</div>
              <div style={{ display: 'flex', fontSize: 11, color: '#93c5fd', marginTop: 4 }}>Worker and advertiser workflow</div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 12, marginTop: 18 }}>
            <div style={{ display: 'flex', flexDirection: 'column', flex: 1, border: '1px solid rgba(96,165,250,.20)', borderRadius: 13, padding: 13, background: 'rgba(37,99,235,.13)' }}>
              <div style={{ display: 'flex', fontSize: 11, color: '#bae6fd', fontWeight: 800 }}>TASK LIST</div>
              <div style={{ display: 'flex', height: 7, marginTop: 16, width: '92%', borderRadius: 8, background: '#60a5fa' }} />
              <div style={{ display: 'flex', height: 7, marginTop: 11, width: '72%', borderRadius: 8, background: '#38bdf8' }} />
              <div style={{ display: 'flex', height: 7, marginTop: 11, width: '82%', borderRadius: 8, background: '#60a5fa' }} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', flex: 1, border: '1px solid rgba(34,211,238,.24)', borderRadius: 13, padding: 13, background: 'rgba(8,145,178,.12)' }}>
              <div style={{ display: 'flex', fontSize: 11, color: '#a5f3fc', fontWeight: 800 }}>PROOF REVIEW</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 11, marginTop: 15 }}>
                {[0, 1, 2].map((item) => (
                  <div key={item} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{ display: 'flex', width: 18, height: 18, borderRadius: 99, background: '#0891b2', alignItems: 'center', justifyContent: 'center', color: '#ffffff', fontSize: 10 }}>OK</div>
                    <div style={{ display: 'flex', height: 7, width: item === 1 ? '65%' : '88%', borderRadius: 8, background: 'rgba(191,219,254,.62)' }} />
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', height: 132, justifyContent: 'space-between', marginTop: 15, border: '1px solid rgba(125,211,252,.16)', borderRadius: 13, padding: 13, background: 'rgba(255,255,255,.035)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#bae6fd' }}>
              <div style={{ display: 'flex' }}>WORKSPACE ACTIVITY</div>
              <div style={{ display: 'flex' }}>PREVIEW</div>
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-end', height: 74, gap: 8 }}>
              {[28, 44, 37, 62, 48, 70, 54, 84, 66, 94].map((height, index) => (
                <div key={index} style={{ display: 'flex', flex: 1, height: height + '%', borderRadius: '5px 5px 1px 1px', background: index % 2 ? '#38bdf8' : '#22d3ee' }} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>,
    { width: 1200, height: 630 }
  );
}
