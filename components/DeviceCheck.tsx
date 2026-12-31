'use client'
import { useState } from 'react'

type Result = { ok: boolean; title: string; text: string; gpu: string }

export function DeviceCheck() {
  const [busy, setBusy] = useState(false), [r, setR] = useState<Result | null>(null)

  async function run() {
    setBusy(true); setR(null)
    const canvas = document.createElement('canvas'); canvas.width = 1280; canvas.height = 720
    const gl = canvas.getContext('webgl2')
    if (!gl) {
      setR({ ok: false, title: '不支持 3D', text: '可以用静态图模式上课。建议先更新浏览器，或打开硬件加速后再测一次。', gpu: '' })
      return setBusy(false)
    }
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    const gpu = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
    // 画一段有计算量的画面，数 2 秒内能画多少帧
    const make = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s }
    const p = gl.createProgram()!
    gl.attachShader(p, make(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 v=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(v,0,1);}'))
    gl.attachShader(p, make(gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float;uniform float t;out vec4 c;void main(){vec3 a=vec3(gl_FragCoord.xy*.01,t);for(int i=0;i<60;i++)a=abs(sin(a.yzx*1.3+a*.4));c=vec4(a,1);}'))
    gl.linkProgram(p); gl.useProgram(p)
    const at = gl.getUniformLocation(p, 't'), pixel = new Uint8Array(4)
    let n = 0
    const from = performance.now()
    await new Promise<void>(done => {
      const step = () => {
        const now = performance.now()
        gl.uniform1f(at, now / 1000); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); n++
        now - from < 2000 ? requestAnimationFrame(step) : done()
      }
      requestAnimationFrame(step)
    })
    const fps = Math.round(n * 1000 / (performance.now() - from))
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    setR(fps >= 40 ? { ok: true, title: '可以流畅使用', text: `测试画面每秒 ${fps} 帧。`, gpu }
      : fps >= 20 ? { ok: true, title: '可以使用', text: `测试画面每秒 ${fps} 帧，复杂场景可能稍慢。`, gpu }
      : { ok: false, title: '可能会卡', text: `测试画面每秒 ${fps} 帧。请确认已打开硬件加速，或换一台设备。`, gpu })
    setBusy(false)
  }

  return <div className="device">
    <button className="btn dark" onClick={run} disabled={busy}>{busy ? '检测中，约 2 秒' : '开始检测'}</button>
    <div role="status">{r && <><strong className={r.ok ? 'ok' : 'bad'}>{r.title}</strong><p>{r.text}</p>{r.gpu && <p className="gpu">显卡：{r.gpu}</p>}</>}</div>
  </div>
}
