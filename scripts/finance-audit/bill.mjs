#!/usr/bin/env node
/** Phase A2: bill all enrolled students (monthly fees, Bhadra–Mangsir 2083) with the seed's own invoice step. */
import { createSeed } from '../test-seed/run.mjs'
import { client } from './lib.mjs'
const api = await client('admin')
const seed = createSeed({ api, dryRun: false, log: (m) => console.error(m) })
await seed.run(['invoices'])
