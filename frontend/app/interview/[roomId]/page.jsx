"use client";

import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { useParams } from "next/navigation";

export default function Page() {
  const { roomId } = useParams();

  const localVideo = useRef(null);
  const remoteVideo = useRef(null);
  const peerRef = useRef(null); // 👈 important

  const [role, setRole] = useState(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [isSharing, setIsSharing] = useState(false);

  useEffect(() => {
    const socket = io("http://localhost:3000");

    let stream;
    let isInitiator = false;

    const init = async () => {
      stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });

      localVideo.current.srcObject = stream;

      peerRef.current = new RTCPeerConnection({
        iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
      });

      stream.getTracks().forEach((track) => {
        peerRef.current.addTrack(track, stream);
      });

      peerRef.current.ontrack = (e) => {
        if (!remoteVideo.current.srcObject) {
          remoteVideo.current.srcObject = e.streams[0];
        }
      };

      peerRef.current.onicecandidate = (e) => {
        if (e.candidate) {
          socket.emit("candidate", {
            roomId,
            candidate: e.candidate,
          });
        }
      };

      socket.emit("join-room", { roomId });

      socket.on("ready", async () => {
        if (!isInitiator) return;

        const offer = await peerRef.current.createOffer();
        await peerRef.current.setLocalDescription(offer);

        socket.emit("offer", { roomId, offer });
      });

      socket.on("offer", async (offer) => {
        await peerRef.current.setRemoteDescription(offer);

        const answer = await peerRef.current.createAnswer();
        await peerRef.current.setLocalDescription(answer);

        socket.emit("answer", { roomId, answer });
      });

      socket.on("answer", async (answer) => {
        await peerRef.current.setRemoteDescription(answer);
      });

      socket.on("role", (r) => {
        isInitiator = r === "initiator";
        setRole(r);
      });

      socket.on("candidate", async (candidate) => {
        try {
          await peerRef.current.addIceCandidate(candidate);
        } catch (err) {
          console.error(err);
        }
      });
    };

    init();

    return () => {
      socket.disconnect();
      stream?.getTracks().forEach((t) => t.stop());
      peerRef.current?.close();
    };
  }, [roomId]);

  // 🎤 Mute
  const toggleMute = () => {
    const track = localVideo.current.srcObject?.getAudioTracks()[0];
    if (track) {
      track.enabled = isMuted;
      setIsMuted(!isMuted);
    }
  };

  // 🎥 Camera
  const toggleVideo = () => {
    const track = localVideo.current.srcObject?.getVideoTracks()[0];
    if (track) {
      track.enabled = isVideoOff;
      setIsVideoOff(!isVideoOff);
    }
  };

  // 🖥️ Screen Share
  const startScreenShare = async () => {
    try {
      const screenStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
      });

      const screenTrack = screenStream.getVideoTracks()[0];

      const sender = peerRef.current
        .getSenders()
        .find((s) => s.track && s.track.kind === "video");

      if (sender) {
        sender.replaceTrack(screenTrack);
      }

      localVideo.current.srcObject = screenStream;
      setIsSharing(true);

      // when user stops sharing
      screenTrack.onended = async () => {
        const camStream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true,
        });

        const camTrack = camStream.getVideoTracks()[0];

        if (sender) {
          sender.replaceTrack(camTrack);
        }

        localVideo.current.srcObject = camStream;
        setIsSharing(false);
      };
    } catch (err) {
      console.error("Screen share error:", err);
    }
  };

  // ❌ Leave
  const leaveCall = () => {
    localVideo.current.srcObject?.getTracks().forEach((t) => t.stop());
    window.location.href = "/";
  };

  return (
    <div className="h-screen w-full bg-gradient-to-br from-slate-900 to-black text-white flex flex-col items-center justify-center">

      {/* Videos */}
      <div className="flex gap-6 mb-10">

        {/* Local */}
        <div className="relative w-[40vw] h-96 bg-black rounded-2xl overflow-hidden border border-white/10 flex items-center justify-center">
          <video
            ref={localVideo}
            autoPlay
            muted
            playsInline
            className="w-full h-full object-cover"
          />
          <span className="absolute bottom-2 left-2 text-xs bg-black/60 px-2 py-1 rounded-md">
            You {isSharing && "(Sharing Screen)"}
          </span>
        </div>

        {/* Remote */}
        <div className="relative w-[40vw] h-96 bg-black rounded-2xl overflow-hidden border border-white/10 flex items-center justify-center">
          <video
            ref={remoteVideo}
            autoPlay
            playsInline
            className="w-full h-full object-cover"
          />
          <span className="absolute bottom-2 left-2 text-xs bg-black/60 px-2 py-1 rounded-md">
            {role === "initiator" ? "Candidate" : "Interviewer"}
          </span>
        </div>

      </div>

      {/* Controls */}
      <div className="flex gap-6 bg-white/5 backdrop-blur-lg px-6 py-4 rounded-2xl border border-white/10 shadow-lg">

        <button
          onClick={toggleMute}
          className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 transition"
        >
          {isMuted ? "Unmute" : "Mute"}
        </button>

        <button
          onClick={toggleVideo}
          className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 transition"
        >
          {isVideoOff ? "Start Video" : "Stop Video"}
        </button>

        <button
          onClick={startScreenShare}
          className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 transition"
        >
          {isSharing ? "Sharing..." : "Share Screen"}
        </button>

        <button
          onClick={leaveCall}
          className="px-4 py-2 rounded-xl bg-red-500 hover:bg-red-600 transition"
        >
          Leave
        </button>

      </div>
    </div>
  );
}