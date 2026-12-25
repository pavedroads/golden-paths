// Before the tests, on GitHub only: one build fetches every Java package, so the tests that build side by side find them here.
// Many builds share an address there, and Maven's registry answers "429 Too Many Requests" when all of them ask at once (seen on 25 December).
import { make } from '../start/make.js'
import { answers, build, noJava, write } from './tools.ts'

if (process.env.CI && !noJava) await build(write(make(answers('worker', { language: 'java' }))), 'java')
