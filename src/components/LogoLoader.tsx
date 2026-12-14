import React from 'react'

interface LogoLoaderProps {
  size?: number
  label?: string
  labelClassName?: string
}

export const LogoLoader: React.FC<LogoLoaderProps> = ({
  size = 160,
  label,
  labelClassName = 'text-xs font-semibold tracking-wider uppercase text-slate-400',
}) => {
  const scale = size / 260
  return (
    <div className="flex flex-col items-center justify-center gap-5">
      <div style={{ width: size, height: size }} className="relative flex items-center justify-center">
        <div
          className="np-loader-wrapper"
          style={{ transform: `scale(${scale})`, transformOrigin: 'center' }}
        >
          <div className="np-glow-ring" />
          <img src="/logo.png" alt="QikPrint" className="np-loader-mark" />
        </div>
      </div>
      {label && <div className={labelClassName}>{label}</div>}
    </div>
  )
}
