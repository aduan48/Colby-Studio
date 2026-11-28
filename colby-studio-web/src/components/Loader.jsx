import React from 'react'
import vinyl from '../assets/a_side_vinyl.webp'
import '../styles/Loader.css'

/** Turntable scene: record + Bauhaus tonearm */
const Stage = () => (
  <div className="loader-stage">
    {/* sound-wave rings, echoing the pulses in RippleCanvas */}
    <span className="loader-ring" />
    <span className="loader-ring" />
    <span className="loader-ring" />
    <img className="loader-vinyl" src={vinyl} alt="" />
    <div className="loader-base" />
    <div className="loader-arm">
      <span className="loader-arm__weight" />
      <span className="loader-arm__bar" />
      <span className="loader-arm__head" />
      <span className="loader-arm__pivot" />
    </div>
  </div>
)

// Background is rendered twice (top/bottom halves) so it can split open; the record zooms past the camera on top
function Loader() {
  return (
    <div className="loader" role="status" aria-label="Loading">
      <div className="loader-half loader-half--top"><div className="loader-bg" /></div>
      <div className="loader-half loader-half--bottom"><div className="loader-bg" /></div>
      <div className="loader-seam" />
      <div className="loader-scene"><Stage /></div>
    </div>
  )
}

export default Loader
