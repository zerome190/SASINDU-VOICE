
import { useEffect, useRef, useState } from 'react'
import {
  Room, RoomEvent, Track
} from 'livekit-client'
import {
  AudioLines, Headphones, Plus, Users, Mic, MicOff,
  PhoneOff, Copy, Check, Radio, ShieldCheck,
  ArrowRight, Volume2, Settings, Sparkles
} from 'lucide-react'
import './App.css'

const API_URL = 'http://localhost:3000'

function App() {
  const [roomId, setRoomId] = useState('')
  const [joinId, setJoinId] = useState(
    () => new URLSearchParams(window.location.search).get('room') || ''
  )
  const [micOn, setMicOn] = useState(false)
  const [copied, setCopied] = useState(false)
  const [inRoom, setInRoom] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [members, setMembers] = useState<string[]>([])

  const roomRef = useRef<Room | null>(null)
  const audioElements = useRef<Set<HTMLMediaElement>>(new Set())

  const updateMembers = (room: Room) => {
    setMembers([
      room.localParticipant.identity,
      ...Array.from(room.remoteParticipants.values()).map(p => p.identity)
    ])
  }

  const connectToRoom = async (roomName: string) => {
    setBusy(true)
    setError('')

    let newRoom: Room | null = null

    try {
      const identity = 'guest-' + Math.random().toString(36).slice(2, 10)

      const response = await fetch(`${API_URL}/api/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomName, identity })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Could not join room')
      }

      newRoom = new Room()
      roomRef.current = newRoom

      newRoom.on(RoomEvent.ParticipantConnected, () => updateMembers(newRoom!))
      newRoom.on(RoomEvent.ParticipantDisconnected, () => updateMembers(newRoom!))

      newRoom.on(RoomEvent.TrackSubscribed, (track) => {
        if (track.kind === Track.Kind.Audio) {
          const audio = track.attach()
          audio.autoplay = true
          audioElements.current.add(audio)
          document.body.appendChild(audio)
        }
      })

      newRoom.on(RoomEvent.TrackUnsubscribed, (track) => {
        track.detach().forEach(element => {
          audioElements.current.delete(element)
          element.remove()
        })
      })

      newRoom.on(RoomEvent.Disconnected, () => {
        audioElements.current.forEach(element => element.remove())
        audioElements.current.clear()
        roomRef.current = null
        setInRoom(false)
        setMicOn(false)
        setMembers([])
      })

      await newRoom.connect(data.serverUrl, data.participantToken)
      await newRoom.localParticipant.setMicrophoneEnabled(true)

      setRoomId(roomName)
      setMicOn(true)
      setInRoom(true)
      updateMembers(newRoom)
      window.history.replaceState({}, '', `/?room=${roomName}`)
    } catch (err) {
      if (newRoom) await newRoom.disconnect()
      roomRef.current = null
      setError(err instanceof Error ? err.message : 'Connection failed')
    } finally {
      setBusy(false)
    }
  }

  const createRoom = async () => {
    setBusy(true)
    setError('')

    try {
      const response = await fetch(`${API_URL}/api/rooms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Could not create room')
      }

      await connectToRoom(data.roomName)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Room creation failed')
      setBusy(false)
    }
  }

  const joinRoom = async () => {
    const code = joinId.trim().toUpperCase()
    if (!code) return
    await connectToRoom(code)
  }

  const toggleMic = async () => {
    const room = roomRef.current
    if (!room) return

    try {
      await room.localParticipant.setMicrophoneEnabled(!micOn)
      setMicOn(!micOn)
    } catch {
      setError('Microphone access failed. Check browser permissions.')
    }
  }

  const copyLink = async () => {
    const link = `${window.location.origin}/?room=${roomId}`

    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('Copy this invite link:', link)
    }
  }

  const leaveRoom = async () => {
    await roomRef.current?.disconnect()
    roomRef.current = null

    audioElements.current.forEach(element => element.remove())
    audioElements.current.clear()

    setInRoom(false)
    setRoomId('')
    setMicOn(false)
    setMembers([])
    setError('')
    window.history.replaceState({}, '', '/')
  }

  useEffect(() => {
    return () => {
      roomRef.current?.disconnect()
      audioElements.current.forEach(element => element.remove())
      audioElements.current.clear()
    }
  }, [])

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon"><AudioLines size={23} /></div>
          <div>
            <h2>SASINDU<span>VOICE</span></h2>
            <small>PRIVATE VOICE SPACE</small>
          </div>
        </div>

        <div className="side-label">WORKSPACE</div>
        <div className="nav-item active">
          <Radio size={18} /> Voice Rooms
        </div>
        <div className="nav-item">
          <Users size={18} /> Participants
        </div>

        <div className="sidebar-bottom">
          <div className="secure-card">
            <ShieldCheck size={20} />
            <div>
              <strong>Private & Secure</strong>
              <small>Your voice space</small>
            </div>
          </div>
          <div className="profile">
            <div className="avatar">S</div>
            <div className="profile-info">
              <strong>My Account</strong>
              <small>Voice Member</small>
            </div>
            <Settings size={18} />
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb">
            Workspace <span>/</span> <strong>Voice Rooms</strong>
          </div>
          <div className="online-status">
            <span className="status-dot" /> System Ready
          </div>
        </header>

        {error && <div className="bottom-note">{error}</div>}

        {!inRoom ? (
          <section className="dashboard">
            <div className="welcome">
              <div className="eyebrow"><Sparkles size={14} /> YOUR PRIVATE VOICE NETWORK</div>
              <h1>Talk freely.<br /><span>Stay connected.</span></h1>
              <p>A private space for your closest friends.<br />
                Simple, clear and uninterrupted voice conversations.</p>
            </div>

            <div className="hero-card">
              <div className="hero-glow" />
              <div className="hero-content">
                <div className="hero-icon"><Headphones size={34} /></div>
                <div className="hero-tag">PRIVATE VOICE ROOM</div>
                <h2>Your people.<br />Your conversation.</h2>
                <p>Create a room and invite up to three friends.</p>
                <div className="participant-preview">
                  {[1, 2, 3, 4].map(n => (
                    <div className={`mini-avatar avatar-${n}`} key={n}>
                      <Users size={15} />
                    </div>
                  ))}
                  <span>UP TO 4 MEMBERS</span>
                </div>
              </div>
              <div className="sound-wave">
                {[18, 30, 44, 25, 55, 34, 48, 22, 38, 16, 42, 26, 52, 19, 34, 45, 23, 36].map((h, i) => (
                  <span key={i} style={{ height: `${h}px` }} />
                ))}
              </div>
            </div>

            <div className="section-heading">
              <div>
                <h3>Get started</h3>
                <p>Choose how you want to connect.</p>
              </div>
              <div className="capacity"><Users size={15} /> 4 MEMBERS MAX</div>
            </div>

            <div className="action-grid">
              <div className="action-card create-card">
                <div className="action-icon purple"><Plus size={23} /></div>
                <h3>Create a room</h3>
                <p>Start a new private voice room and invite your friends.</p>
                <button className="primary-btn" onClick={createRoom} disabled={busy}>
                  {busy ? 'Connecting...' : 'Create Voice Room'} <ArrowRight size={17} />
                </button>
              </div>

              <div className="action-card join-card">
                <div className="action-icon blue"><Radio size={22} /></div>
                <h3>Join a room</h3>
                <p>Have an invite code? Enter it below to join your friends.</p>
                <div className="join-input">
                  <input
                    value={joinId}
                    onChange={e => setJoinId(e.target.value)}
                    placeholder="Enter room code"
                    maxLength={12}
                  />
                  <button onClick={joinRoom} aria-label="Join room" disabled={busy}>
                    <ArrowRight size={19} />
                  </button>
                </div>
              </div>
            </div>

            <div className="bottom-note">
              <ShieldCheck size={16} />
              <span>Private conversations. Maximum 4 participants per room.</span>
            </div>
          </section>
        ) : (
          <section className="room-page">
            <div className="room-heading">
              <div>
                <div className="eyebrow"><Radio size={14} /> LIVE VOICE SESSION</div>
                <h1>Your Voice Room</h1>
                <p>Room ID: <strong>{roomId}</strong></p>
              </div>
              <button className="invite-btn" onClick={copyLink}>
                {copied ? <Check size={17} /> : <Copy size={17} />}
                {copied ? 'Copied!' : 'Copy Invite Link'}
              </button>
            </div>

            <div className="room-panel">
              <div className="room-top">
                <div><span className="status-dot" /> CONNECTED</div>
                <span>{members.length} / 4 MEMBERS CONNECTED</span>
              </div>

              <div className="members-grid">
                {[0, 1, 2, 3].map(index => {
                  const identity = members[index]
                  return (
                    <div className="member-card" key={index}>
                      <div className={`member-avatar member-${index + 1}`}>
                        {identity ? (index === 0 ? 'S' : <Users size={26} />) : <Users size={26} />}
                      </div>
                      <strong>{identity ? (index === 0 ? 'You' : identity) : `Waiting for friend ${index}`}</strong>
                      <small>{identity ? (index === 0 ? 'YOU' : 'CONNECTED') : 'EMPTY SLOT'}</small>
                      {index === 0 && <div className="member-mic">{micOn ? <Mic size={14} /> : <MicOff size={14} />}</div>}
                    </div>
                  )
                })}
              </div>

              <div className="room-controls">
                <button className={`control-btn ${micOn ? '' : 'muted'}`} onClick={toggleMic}>
                  {micOn ? <Mic size={21} /> : <MicOff size={21} />}
                  <span>{micOn ? 'Mute' : 'Unmute'}</span>
                </button>
                <button className="leave-btn" onClick={leaveRoom}>
                  <PhoneOff size={21} /> Leave Room
                </button>
                <button className="control-btn" title="Audio settings">
                  <Volume2 size={21} /><span>Audio</span>
                </button>
              </div>
            </div>
            <div className="bottom-note">
              <ShieldCheck size={16} />
              <span>You are connected. Invite your friends to join.</span>
            </div>
          </section>
        )}
      </main>
    </div>
  )
}

export default App
