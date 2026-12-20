import React, { useState, useEffect, useRef } from 'react'
import { Camera, cameraApi } from '../../services/api'
import type { CircularHandoverState, TacticalEntity } from './radarPresets'

interface TacticalLiveStreamFeedProps {
  camera: Camera | null
  handover: CircularHandoverState
  selectedEntity: TacticalEntity | null
  isSimRunning: boolean
}

export function TacticalLiveStreamFeed({
  camera,
  handover,
  selectedEntity,
  isSimRunning
}: TacticalLiveStreamFeedProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [streamError, setStreamError] = useState(false)
  const [streamLoaded, setStreamLoaded] = useState(false)
  const [timeStr, setTimeStr] = useState('')
  const frameRef = useRef(0)

  // Reset stream status when camera changes
  useEffect(() => {
    setStreamError(false)
    setStreamLoaded(false)
  }, [camera?.camera_id])

  // Live millisecond timecode for tactical HUD
  useEffect(() => {
    const updateTime = () => {
      const now = new Date()
      const time = now.toTimeString().split(' ')[0]
      const ms = String(Math.floor(now.getMilliseconds() / 10)).padStart(2, '0')
      setTimeStr(`${time}:${ms}`)
    }
    updateTime()
    const timer = setInterval(updateTime, 60)
    return () => clearInterval(timer)
  }, [])

  // Canvas animation loop (active whenever stream is not loaded or has error or during simulation)
  useEffect(() => {
    if (!canvasRef.current || (streamLoaded && !streamError)) return

    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let animId: number
    let localFrame = 0

    const render = () => {
      localFrame++
      frameRef.current = localFrame
      const width = canvas.width
      const height = canvas.height

      // 1. Clear & Background Gradient (Deep tactical CCTV surveillance palette)
      const grad = ctx.createLinearGradient(0, 0, 0, height)
      grad.addColorStop(0, '#040b17')
      grad.addColorStop(0.5, '#02060e')
      grad.addColorStop(1, '#060f1c')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, width, height)

      // 2. Horizon & Tactical Perspective Grid
      ctx.strokeStyle = '#08253d'
      ctx.lineWidth = 1
      const horizonY = height * 0.42
      ctx.beginPath()
      ctx.moveTo(0, horizonY)
      ctx.lineTo(width, horizonY)
      for (let i = -width; i < width * 2; i += 70) {
        ctx.moveTo(width / 2, horizonY)
        ctx.lineTo(i, height)
      }
      for (let y = horizonY + 15; y < height; y += (y - horizonY) * 0.35 + 8) {
        ctx.moveTo(0, y)
        ctx.lineTo(width, y)
      }
      ctx.stroke()

      // 3. Sector Architecture Outlines (buildings/fences in distance)
      ctx.fillStyle = '#061626'
      ctx.fillRect(40, horizonY - 45, 90, 45)
      ctx.fillRect(150, horizonY - 65, 120, 65)
      ctx.fillRect(440, horizonY - 55, 140, 55)
      ctx.strokeStyle = '#0e385e'
      ctx.strokeRect(40, horizonY - 45, 90, 45)
      ctx.strokeRect(150, horizonY - 65, 120, 65)
      ctx.strokeRect(440, horizonY - 55, 140, 55)

      // 4. Moving Scanline / Radar Laser Sweep
      const scanY = (localFrame * 2.2) % height
      const scanGrad = ctx.createLinearGradient(0, scanY - 20, 0, scanY + 2)
      scanGrad.addColorStop(0, 'rgba(0, 240, 255, 0)')
      scanGrad.addColorStop(1, 'rgba(0, 240, 255, 0.12)')
      ctx.fillStyle = scanGrad
      ctx.fillRect(0, scanY - 20, width, 22)
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.4)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(0, scanY)
      ctx.lineTo(width, scanY)
      ctx.stroke()

      // 5. Interlaced Scanlines Overlay
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)'
      for (let y = 0; y < height; y += 4) {
        ctx.fillRect(0, y, width, 1.5)
      }

      // 6. TARGET TRACKING & HANDOVER VISUALIZATION
      if (handover.active) {
        const isFrom = camera?.camera_id === handover.fromCamId
        const isTo = camera?.camera_id === handover.toCamId

        if (isFrom || isTo) {
          // Calculate animated target position in frame
          let targetX = width * 0.5
          let targetY = height * 0.58
          let targetW = 64
          let targetH = 120

          if (isFrom) {
            if (handover.stage === 'in_cam') {
              targetX = width * 0.48 + Math.sin(localFrame * 0.05) * 15
            } else if (handover.stage === 'transition') {
              targetX = width * (0.48 + handover.progress * 0.45)
            }
          } else if (isTo) {
            if (handover.stage === 'transition') {
              targetX = width * (0.05 + handover.progress * 0.43)
            } else {
              targetX = width * 0.5
            }
          }

          const boxLeft = targetX - targetW / 2
          const boxTop = targetY - targetH / 2

          const isConfirmed = handover.stage === 'handover_confirmed'
          const strokeCol = isConfirmed ? '#00e676' : isTo ? '#00e5ff' : '#ff9100'
          const fillBg = isConfirmed ? 'rgba(0, 230, 118, 0.15)' : isTo ? 'rgba(0, 229, 255, 0.12)' : 'rgba(255, 145, 0, 0.14)'

          // Target Body Silhouette (Tactical Pedestrian Figure)
          ctx.fillStyle = isConfirmed ? '#00e676' : '#ff5252'
          // Head
          ctx.beginPath()
          ctx.arc(targetX, boxTop + 18, 11, 0, Math.PI * 2)
          ctx.fill()
          // Torso
          ctx.fillRect(targetX - 9, boxTop + 32, 18, 48)
          // Animated Legs walking
          const legPhase = Math.sin(localFrame * 0.2) * 12
          ctx.beginPath()
          ctx.moveTo(targetX - 5, boxTop + 80)
          ctx.lineTo(targetX - 7 + legPhase, boxTop + 115)
          ctx.moveTo(targetX + 5, boxTop + 80)
          ctx.lineTo(targetX + 7 - legPhase, boxTop + 115)
          ctx.strokeStyle = ctx.fillStyle
          ctx.lineWidth = 4
          ctx.stroke()

          // Bounding Box
          ctx.fillStyle = fillBg
          ctx.fillRect(boxLeft, boxTop, targetW, targetH)
          ctx.strokeStyle = strokeCol
          ctx.lineWidth = 2
          ctx.strokeRect(boxLeft, boxTop, targetW, targetH)

          // Reticle Corner Brackets
          const kLen = 10
          ctx.lineWidth = 2.5
          ctx.beginPath()
          ctx.moveTo(boxLeft - 3, boxTop + kLen)
          ctx.lineTo(boxLeft - 3, boxTop - 3)
          ctx.lineTo(boxLeft + kLen, boxTop - 3)
          ctx.moveTo(boxLeft + targetW + 3 - kLen, boxTop - 3)
          ctx.lineTo(boxLeft + targetW + 3, boxTop - 3)
          ctx.lineTo(boxLeft + targetW + 3, boxTop + kLen)
          ctx.moveTo(boxLeft - 3, boxTop + targetH - kLen)
          ctx.lineTo(boxLeft - 3, boxTop + targetH + 3)
          ctx.lineTo(boxLeft + kLen, boxTop + targetH + 3)
          ctx.moveTo(boxLeft + targetW + 3 - kLen, boxTop + targetH + 3)
          ctx.lineTo(boxLeft + targetW + 3, boxTop + targetH + 3)
          ctx.lineTo(boxLeft + targetW + 3, boxTop + targetH - kLen)
          ctx.stroke()

          // Identification Tag
          ctx.fillStyle = 'rgba(0, 0, 0, 0.85)'
          ctx.fillRect(boxLeft - 4, boxTop - 22, 120, 18)
          ctx.strokeStyle = strokeCol
          ctx.lineWidth = 1
          ctx.strokeRect(boxLeft - 4, boxTop - 22, 120, 18)

          ctx.fillStyle = strokeCol
          ctx.font = 'bold 10px monospace'
          ctx.fillText(`T-112: RE-ID 99.1%`, boxLeft, boxTop - 9)

          // Sub-telemetry banner
          ctx.fillStyle = 'rgba(0, 0, 0, 0.75)'
          ctx.fillRect(boxLeft - 4, boxTop + targetH + 4, 110, 14)
          ctx.fillStyle = '#ffffff'
          ctx.font = '9px monospace'
          ctx.fillText(`V: 1.3m/s · ${isFrom ? 'HANDOVER OUT' : isConfirmed ? 'LOCKED' : 'ACQUIRING'}`, boxLeft, boxTop + targetH + 15)

          // Pulsing tracking ring on head
          ctx.beginPath()
          ctx.arc(targetX, boxTop + 18, 16 + Math.sin(localFrame * 0.2) * 3, 0, Math.PI * 2)
          ctx.strokeStyle = strokeCol
          ctx.lineWidth = 1.2
          ctx.stroke()
        } else {
          ctx.fillStyle = 'rgba(0, 229, 255, 0.8)'
          ctx.font = '11px monospace'
          ctx.fillText(`CIRCUIT UPLINK ACTIVE · AWAITING PERIMETER TRANSIT`, 40, height * 0.48)
          ctx.fillStyle = 'rgba(255, 255, 255, 0.4)'
          ctx.font = '10px monospace'
          ctx.fillText(`TARGET CURRENTLY AT: ${handover.fromCamName || 'NEXT NODE'}`, 40, height * 0.55)
        }
      } else {
        const pedX = ((localFrame * 1.5) % (width + 100)) - 50
        const pedY = height * 0.62
        ctx.fillStyle = '#00b4d8'
        ctx.beginPath()
        ctx.arc(pedX, pedY - 35, 8, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillRect(pedX - 6, pedY - 25, 12, 35)

        ctx.strokeStyle = 'rgba(0, 229, 255, 0.6)'
        ctx.lineWidth = 1.2
        ctx.strokeRect(pedX - 16, pedY - 48, 32, 65)
        ctx.fillStyle = 'rgba(0, 0, 0, 0.7)'
        ctx.fillRect(pedX - 16, pedY - 60, 75, 12)
        ctx.fillStyle = '#00e5ff'
        ctx.font = '8.5px monospace'
        ctx.fillText('PERSON 94%', pedX - 14, pedY - 51)
      }

      // 7. Tactical Crosshair Reticle Center
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.25)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.arc(width / 2, height / 2, 28, 0, Math.PI * 2)
      ctx.moveTo(width / 2 - 38, height / 2)
      ctx.lineTo(width / 2 - 14, height / 2)
      ctx.moveTo(width / 2 + 14, height / 2)
      ctx.lineTo(width / 2 + 38, height / 2)
      ctx.moveTo(width / 2, height / 2 - 38)
      ctx.lineTo(width / 2, height / 2 - 14)
      ctx.moveTo(width / 2, height / 2 + 14)
      ctx.lineTo(width / 2, height / 2 + 38)
      ctx.stroke()

      // 8. OSD Header & Telemetry Data
      ctx.fillStyle = 'rgba(0, 0, 0, 0.6)'
      ctx.fillRect(0, 0, width, 24)
      ctx.fillRect(0, height - 22, width, 22)

      ctx.fillStyle = '#00e5ff'
      ctx.font = 'bold 10px monospace'
      ctx.fillText(`CAM: ${camera?.camera_id || 'NODE'} · ${camera?.name?.split(':')[0] || 'PERIMETER'}`, 10, 16)

      ctx.fillStyle = localFrame % 30 < 15 ? '#ff1744' : '#770011'
      ctx.beginPath()
      ctx.arc(width - 92, 12, 4.5, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#00e676'
      ctx.font = 'bold 10px monospace'
      ctx.fillText('REC 25.0 FPS', width - 82, 16)

      ctx.fillStyle = '#94a3b8'
      ctx.font = '9.5px monospace'
      ctx.fillText(`LOC: ${camera?.location || 'CAMPUS SECTOR'}`, 10, height - 8)

      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 9.5px monospace'
      const timeVal = new Date().toISOString().replace('T', ' ').slice(11, 19)
      ctx.fillText(`${timeVal}:${String(localFrame % 25).padStart(2, '0')}  FRM #${localFrame}`, width - 180, height - 8)

      animId = requestAnimationFrame(render)
    }

    animId = requestAnimationFrame(render)
    return () => cancelAnimationFrame(animId)
  }, [camera, handover, selectedEntity, isSimRunning, streamLoaded, streamError])

  return (
    <div className="relative w-full h-full bg-black flex items-center justify-center overflow-hidden">
      {/* 1. Real MJPEG Camera Stream (for live webcams / RTSP streams) */}
      {camera && (camera as any).is_real && (
        <img
          key={camera.camera_id}
          src={cameraApi.streamUrl(camera.camera_id)}
          alt={camera.name}
          className={`w-full h-full object-cover transition-opacity duration-300 ${streamLoaded && !streamError ? 'opacity-100' : 'hidden'}`}
          onLoad={() => {
            setStreamLoaded(true)
            setStreamError(false)
          }}
          onError={() => {
            setStreamError(true)
            setStreamLoaded(false)
          }}
        />
      )}

      {/* 2. Tactical Live Surveillance Canvas (active when stream is simulated, offline, or during handover simulation) */}
      {(!(camera as any)?.is_real || !streamLoaded || streamError) && (
        <canvas
          ref={canvasRef}
          width={640}
          height={360}
          className="w-full h-full object-cover block"
        />
      )}

      {/* 3. Live HUD Overlay (Always visible on top of both Real Stream and Canvas) */}
      <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-2">
        {/* Corner Reticle Brackets */}
        <div className="absolute top-2 left-2 w-3.5 h-3.5 border-t-2 border-l-2 border-cyan-400/80" />
        <div className="absolute top-2 right-2 w-3.5 h-3.5 border-t-2 border-r-2 border-cyan-400/80" />
        <div className="absolute bottom-2 left-2 w-3.5 h-3.5 border-b-2 border-l-2 border-cyan-400/80" />
        <div className="absolute bottom-2 right-2 w-3.5 h-3.5 border-b-2 border-r-2 border-cyan-400/80" />

        {/* Top Badges */}
        <div className="flex justify-between items-center z-10">
          <div className="flex items-center gap-1.5 bg-black/80 px-2 py-0.5 rounded border border-white/10 text-[10px] font-mono text-cyan-300">
            <span className={`w-1.5 h-1.5 rounded-full ${(camera as any)?.is_real ? 'bg-red-500 animate-ping' : 'bg-emerald-400 animate-pulse'}`} />
            <span>{(camera as any)?.is_real ? '🔴 LIVE CAMERA:' : 'SIM NODE:'} {camera?.camera_id || 'NODE'}</span>
          </div>
          <div className="flex items-center gap-1 bg-black/80 px-2 py-0.5 rounded border border-white/10 text-[10px] font-mono text-emerald-400">
            <span className={`w-1.5 h-1.5 rounded-full ${(camera as any)?.is_real ? 'bg-red-500 animate-ping' : 'bg-cyan-400 animate-pulse'}`} />
            <span>{(camera as any)?.is_real ? 'HARDWARE FEED' : 'AI SIMULATION'}</span>
          </div>
        </div>

        {/* Handover Real-Time Telemetry Bar (overlaid on top of webcam stream if live) */}
        {handover.active && streamLoaded && !streamError && (
          <div className="self-center bg-black/85 border border-amber-500/80 text-amber-300 px-3 py-1 rounded text-[10px] font-mono font-bold flex items-center gap-2 shadow-lg animate-pulse">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
            <span>
              {handover.stage === 'handover_confirmed'
                ? `🟢 TARGET LOCKED IN ${camera?.name.split(':')[0]}`
                : `🚨 TRACKING T-112 ➔ ${handover.toCamName} (ETA ${handover.etaCountdown}s)`}
            </span>
          </div>
        )}

        {/* Bottom Bar OSD */}
        <div className="flex justify-between items-center text-[10px] font-mono text-slate-300 z-10">
          <span className="bg-black/80 px-1.5 py-0.5 rounded border border-white/10">
            {(camera as any)?.is_real ? `LIVE HARDWARE · ${camera?.location || 'Station'}` : (camera?.location || 'Perimeter Simulation Node')}
          </span>
          <span className="bg-black/80 px-1.5 py-0.5 rounded border border-white/10 text-cyan-300">
            {timeStr}
          </span>
        </div>
      </div>
    </div>
  )
}

interface NavTooltipBtnProps {
  icon: React.ReactNode
  onClick?: () => void
  active?: boolean
  activeClass?: string
  inactiveClass?: string
  title: string
  subtitle?: string
  badge?: string
  disabled?: boolean
  className?: string
}

export function NavTooltipBtn({
  icon,
  onClick,
  active,
  activeClass = 'bg-cyan-500/30 text-cyan-200 border-cyan-400/80 shadow-[0_0_8px_rgba(0,229,255,0.3)]',
  inactiveClass = 'bg-black/60 text-slate-400 hover:text-white hover:bg-white/10 border-ops-border/80',
  title,
  subtitle,
  badge,
  disabled,
  className = ''
}: NavTooltipBtnProps) {
  return (
    <div className="relative group/btn inline-flex items-center">
      <button
        onClick={onClick}
        disabled={disabled}
        className={`w-7 h-7 rounded flex items-center justify-center text-xs transition-all cursor-pointer border select-none ${
          active ? activeClass : inactiveClass
        } ${disabled ? 'opacity-40 cursor-not-allowed' : 'hover:scale-105 active:scale-95'} ${className}`}
      >
        {icon}
      </button>

      {/* Floating Tactical Tooltip Box */}
      <div className="absolute top-full mt-2 left-1/2 -translate-x-1/2 hidden group-hover/btn:flex flex-col items-center pointer-events-none z-50 whitespace-nowrap drop-shadow-2xl">
        <div className="w-2 h-2 bg-[#090e1a] border-t border-l border-cyan-500/60 rotate-45 -mb-1 z-10" />
        <div className="bg-[#090e1a]/95 backdrop-blur-md border border-cyan-500/60 text-slate-100 text-[11px] px-2.5 py-1.5 rounded shadow-2xl flex flex-col items-center text-center">
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-cyan-300 text-[11px] leading-tight font-mono">{title}</span>
            {badge && (
              <span className="text-[9px] font-mono px-1 py-0.2 rounded bg-cyan-500/20 text-cyan-200 border border-cyan-500/40">
                {badge}
              </span>
            )}
          </div>
          {subtitle && <span className="text-[10px] text-slate-400 font-normal leading-tight mt-0.5 max-w-[210px] text-wrap">{subtitle}</span>}
        </div>
      </div>
    </div>
  )
}
