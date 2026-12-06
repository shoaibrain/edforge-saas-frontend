/**
 * /sw.js (S1-17): emitted by the shell build with this build's id, and with
 * SW_KILL=1 as a worker that deletes every cache and unregisters itself.
 */
import { startWorker, type WorkerScope } from './worker'

declare const __EDFORGE_BUILD_ID__: string
declare const __EDFORGE_SW_KILL__: boolean

startWorker(self as unknown as WorkerScope, { build: __EDFORGE_BUILD_ID__, kill: __EDFORGE_SW_KILL__ })
