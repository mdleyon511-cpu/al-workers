import { ImageResponse } from 'next/og';

export const alt = 'AL Workers — Your Digital Task Workspace';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    <div style={{ width:'100%', height:'100%', display:'flex', position:'relative', overflow:'hidden', background:'linear-gradient(128deg,#061327 0%,#0b2344 55%,#09283f 100%)', color:'#f8fafc', fontFamily:'Arial,sans-serif', padding:'54px 62px' }}>
      <div style={{ position:'absolute', inset:0, opacity:.3, backgroundImage:'linear-gradient(rgba(96,165,250,.18) 1px,transparent 1px),linear-gradient(90deg,rgba(96,165,250,.18) 1px,transparent 1px)', backgroundSize:'34px 34px' }}/>
      <div style={{ position:'absolute', width:660, height:660, right:-160, top:-330, borderRadius:999, background:'radial-gradient(circle,rgba(34,211,238,.30),transparent 68%)' }}/>
      <div style={{ display:'flex', flexDirection:'column', justifyContent:'center', width:'47%', zIndex:2 }}>
        <div style={{ fontSize:16, fontWeight:800, letterSpacing:4, color:'#67e8f9', marginBottom:24 }}>ONLINE MICROTASK MARKETPLACE</div>
        <div style={{ fontSize:65, fontWeight:900, lineHeight:1.04, letterSpacing:-2 }}>AL Workers</div>
        <div style={{ fontSize:34, fontWeight:800, marginTop:20, color:'#67e8f9' }}>Your Digital</div>
        <div style={{ fontSize:34, fontWeight:800, color:'#38bdf8' }}>Task Workspace</div>
        <div style={{ fontSize:18, lineHeight:1.45, marginTop:20, color:'#bfdbfe', maxWidth:470 }}>A clear workspace for task publishing, proof submission and review.</div>
      </div>
      <div style={{ display:'flex', flexDirection:'column', width:'53%', justifyContent:'center', paddingLeft:30, zIndex:2 }}>
        <div style={{ display:'flex', flexDirection:'column', border:'1px solid rgba(125,211,252,.48)', borderRadius:24, padding:24, background:'linear-gradient(145deg,rgba(14,42,79,.96),rgba(5,17,37,.94))', boxShadow:'0 20px 65px rgba(2,6,23,.48)' }}>
          <div style={{ display:'flex', alignItems:'center', gap:12, borderBottom:'1px solid rgba(191,219,254,.14)', paddingBottom:18 }}>
            <div style={{ width:40, height:40, borderRadius:12, display:'flex', alignItems:'center', justifyContent:'center', background:'linear-gradient(135deg,#22d3ee,#2563eb)', fontWeight:900 }}>AL</div>
            <div style={{ display:'flex', flexDirection:'column' }}><div style={{ fontSize:18, fontWeight:800 }}>Task workspace</div><div style={{ fontSize:12, color:'#93c5fd' }}>Worker · Advertiser</div></div>
          </div>
          <div style={{ display:'flex', gap:12, marginTop:20 }}>
            <div style={{ flex:1, border:'1px solid rgba(96,165,250,.20)', borderRadius:14, padding:14, background:'rgba(37,99,235,.13)' }}>
              <div style={{ fontSize:12, color:'#bae6fd' }}>TASK LIST</div>
              <div style={{ height:7, marginTop:16, width:'92%', borderRadius:8, background:'#60a5fa' }}/><div style={{ height:7, marginTop:11, width:'72%', borderRadius:8, background:'#38bdf8' }}/><div style={{ height:7, marginTop:11, width:'82%', borderRadius:8, background:'#60a5fa' }}/>
            </div>
            <div style={{ flex:1, border:'1px solid rgba(34,211,238,.24)', borderRadius:14, padding:14, background:'rgba(8,145,178,.12)' }}>
              <div style={{ fontSize:12, color:'#a5f3fc' }}>SUBMISSION REVIEW</div>
              <div style={{ display:'flex', flexDirection:'column', gap:11, marginTop:16 }}>{[0,1,2].map(i=><div key={i} style={{ display:'flex', alignItems:'center', gap:8 }}><div style={{ width:18, height:18, borderRadius:99, background:'#0891b2', display:'flex', alignItems:'center', justifyContent:'center', fontSize:12 }}>✓</div><div style={{ height:7, width:i===1?'65%':'88%', borderRadius:8, background:'rgba(191,219,254,.62)' }}/></div>)}</div>
            </div>
          </div>
          <div style={{ height:130, marginTop:16, border:'1px solid rgba(125,211,252,.16)', borderRadius:14, padding:14, background:'rgba(255,255,255,.035)', display:'flex', flexDirection:'column', justifyContent:'space-between' }}>
            <div style={{ display:'flex', justifyContent:'space-between', fontSize:12, color:'#bae6fd' }}><span>WORKSPACE ACTIVITY</span><span>PREVIEW</span></div>
            <svg viewBox="0 0 500 90" width="100%" height="90"><path d="M0 74 C40 67 56 23 94 38 S152 66 188 31 S252 18 286 41 S344 55 382 19 S448 31 500 4" fill="none" stroke="#22d3ee" strokeWidth="4" strokeLinecap="round"/><path d="M0 83 C48 77 59 52 96 57 S155 70 190 51 S254 43 290 57 S354 67 388 43 S454 53 500 30" fill="none" stroke="#60a5fa" strokeWidth="3" strokeLinecap="round"/></svg>
          </div>
        </div>
      </div>
    </div>,
    { width:1200, height:630 }
  );
}
