'use client';
import type { ComponentType } from 'react';
import './m16.css';
import { TraceLab } from './TraceLab';
import { ContainersLab } from './ContainersLab';
import { RedisLab } from './RedisLab';
import { PubSubLab } from './PubSubLab';
import { ForwardingLab } from './ForwardingLab';

// Labs for module 16. Ids must start with "m16-" (see ModLabId in lib/lesson-types.ts).
export const M16_LABS: Record<string, ComponentType<any>> = {
  'm16-trace': TraceLab,
  'm16-containers': ContainersLab,
  'm16-redisdb': RedisLab,
  'm16-pubsub': PubSubLab,
  'm16-forwarding': ForwardingLab,
};
