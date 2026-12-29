"use client";
import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { detectDevice, type Device } from "@/lib/device";
import Lite from "./Lite";

const Immersive = dynamic(() => import("./Immersive"), { ssr: false, loading: () => <div className="veil" /> });

export default function Experience() {
  const [device, setDevice] = useState<Device | null>(null);
  useEffect(() => setDevice(detectDevice()), []);
  const fallBack = useCallback(() => setDevice((d) => d && { ...d, lite: true }), []);
  if (!device) return <div className="veil" />;
  return device.lite ? <Lite /> : <Immersive device={device} onError={fallBack} />;
}
