'use client';
import type { ComponentType } from 'react';
import './m11.css';
import { PacketLab } from './PacketLab';
import { EncapLab } from './EncapLab';
import { SwitchLab } from './SwitchLab';
import { TcpLab } from './TcpLab';
import { RouteLab } from './RouteLab';

// Labs for module 11. Ids must start with "m11-" (see ModLabId in lib/lesson-types.ts).
export const M11_LABS: Record<string, ComponentType<any>> = {
  'm11-packet': PacketLab,
  'm11-encap': EncapLab,
  'm11-switch': SwitchLab,
  'm11-tcp': TcpLab,
  'm11-route': RouteLab,
};
