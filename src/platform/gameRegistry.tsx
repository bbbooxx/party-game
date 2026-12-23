import type { ReactNode } from 'react'
import { BopomofoPartyApp } from '../games/bopomofo-party/BopomofoPartyApp'
import { BopomofoPartyProjector } from '../games/bopomofo-party/BopomofoPartyProjector'
import type { BopomofoProjectorState } from '../games/bopomofo-party/types'
import { BullsAndCowsApp } from '../games/bulls-and-cows/BullsAndCowsApp'
import { BullsAndCowsProjector } from '../games/bulls-and-cows/BullsAndCowsProjector'
import { RacePhonePanel } from '../games/bulls-and-cows/components/RacePhonePanel'
import type { BullsAndCowsProjectorState } from '../games/bulls-and-cows/types'
import { CardDealerApp } from '../games/card-dealer/CardDealerApp'
import { CardDealerProjector } from '../games/card-dealer/CardDealerProjector'
import { CardDealerPhonePanel } from '../games/card-dealer/components/CardDealerPhonePanel'
import type { CardProjectorState } from '../games/card-dealer/types'
import { EnglishScrambleApp } from '../games/english-scramble/EnglishScrambleApp'
import { EnglishScrambleProjector } from '../games/english-scramble/EnglishScrambleProjector'
import type { EnglishScrambleProjectorState } from '../games/english-scramble/types'
import { EnglishWordCueApp } from '../games/english-word-cue/EnglishWordCueApp'
import { EnglishWordCueProjector } from '../games/english-word-cue/EnglishWordCueProjector'
import type { WordCueProjectorState } from '../games/english-word-cue/types'
import { FlashMathApp } from '../games/flash-math/FlashMathApp'
import { FlashMathProjector } from '../games/flash-math/FlashMathProjector'
import type { FlashMathProjectorState } from '../games/flash-math/types'
import { LiveVoteApp } from '../games/live-vote/LiveVoteApp'
import { LiveVoteProjector } from '../games/live-vote/LiveVoteProjector'
import type { LiveVoteProjectorState } from '../games/live-vote/types'
import { StroopColorApp } from '../games/stroop-color/StroopColorApp'
import { StroopColorProjector } from '../games/stroop-color/StroopColorProjector'
import type { StroopProjectorState } from '../games/stroop-color/types'
import { TextDisassembleApp } from '../games/text-disassemble/TextDisassembleApp'
import { TextDisassembleProjector } from '../games/text-disassemble/TextDisassembleProjector'
import type { TextDisassembleProjectorState } from '../games/text-disassemble/types'
import { UndercoverApp } from '../games/undercover/UndercoverApp'
import { UndercoverProjector } from '../games/undercover/UndercoverProjector'
import { UndercoverPhonePanel } from '../games/undercover/components/UndercoverPhonePanel'
import type { UndercoverProjectorState } from '../games/undercover/types'
import {
  BOPOMOFO_PARTY_GAME_ID,
  BULLS_AND_COWS_GAME_ID,
  CARD_DEALER_GAME_ID,
  ENGLISH_SCRAMBLE_GAME_ID,
  ENGLISH_WORD_CUE_GAME_ID,
  FLASH_MATH_GAME_ID,
  LIVE_VOTE_GAME_ID,
  type PartyGameId,
  STROOP_COLOR_GAME_ID,
  TEXT_DISASSEMBLE_GAME_ID,
  UNDERCOVER_GAME_ID,
} from './games'

export interface RegisteredGame {
  renderHost: (channelName: string) => ReactNode
  renderProjector: (channelName: string, initialState: unknown) => ReactNode
  /** Phone panel below the stage, for games with phone play; it may render nothing */
  renderPhonePanel?: (state: unknown) => ReactNode
}

const REGISTRY: Record<PartyGameId, RegisteredGame> = {
  [TEXT_DISASSEMBLE_GAME_ID]: {
    renderHost: (channelName) => (
      <TextDisassembleApp channelName={channelName} startCovered />
    ),
    renderProjector: (channelName, initialState) => (
      <TextDisassembleProjector
        channelName={channelName}
        initialState={
          (initialState as TextDisassembleProjectorState | undefined) ?? null
        }
      />
    ),
  },
  [ENGLISH_SCRAMBLE_GAME_ID]: {
    renderHost: (channelName) => (
      <EnglishScrambleApp channelName={channelName} startCovered />
    ),
    renderProjector: (channelName, initialState) => (
      <EnglishScrambleProjector
        channelName={channelName}
        initialState={
          (initialState as EnglishScrambleProjectorState | undefined) ?? null
        }
      />
    ),
  },
  [FLASH_MATH_GAME_ID]: {
    renderHost: (channelName) => <FlashMathApp channelName={channelName} />,
    renderProjector: (channelName, initialState) => (
      <FlashMathProjector
        channelName={channelName}
        initialState={
          (initialState as FlashMathProjectorState | undefined) ?? null
        }
      />
    ),
  },
  [STROOP_COLOR_GAME_ID]: {
    renderHost: (channelName) => (
      <StroopColorApp channelName={channelName} startCovered />
    ),
    renderProjector: (channelName, initialState) => (
      <StroopColorProjector
        channelName={channelName}
        initialState={
          (initialState as StroopProjectorState | undefined) ?? null
        }
      />
    ),
  },
  [BULLS_AND_COWS_GAME_ID]: {
    renderHost: (channelName) => (
      <BullsAndCowsApp channelName={channelName} startCovered />
    ),
    renderProjector: (channelName, initialState) => (
      <BullsAndCowsProjector
        channelName={channelName}
        initialState={
          (initialState as BullsAndCowsProjectorState | undefined) ?? null
        }
      />
    ),
    renderPhonePanel: (state) => <RacePhonePanel state={state as BullsAndCowsProjectorState} />,
  },
  [BOPOMOFO_PARTY_GAME_ID]: {
    renderHost: (channelName) => <BopomofoPartyApp channelName={channelName} />,
    renderProjector: (channelName, initialState) => (
      <BopomofoPartyProjector
        channelName={channelName}
        initialState={
          (initialState as BopomofoProjectorState | undefined) ?? null
        }
      />
    ),
  },
  [ENGLISH_WORD_CUE_GAME_ID]: {
    renderHost: (channelName) => (
      <EnglishWordCueApp channelName={channelName} />
    ),
    renderProjector: (channelName, initialState) => (
      <EnglishWordCueProjector
        channelName={channelName}
        initialState={
          (initialState as WordCueProjectorState | undefined) ?? null
        }
      />
    ),
  },
  [LIVE_VOTE_GAME_ID]: {
    renderHost: (channelName) => <LiveVoteApp channelName={channelName} />,
    renderProjector: (channelName, initialState) => (
      <LiveVoteProjector
        channelName={channelName}
        initialState={
          (initialState as LiveVoteProjectorState | undefined) ?? null
        }
      />
    ),
  },
  [UNDERCOVER_GAME_ID]: {
    renderHost: (channelName) => <UndercoverApp channelName={channelName} />,
    renderProjector: (channelName, initialState) => (
      <UndercoverProjector
        channelName={channelName}
        initialState={
          (initialState as UndercoverProjectorState | undefined) ?? null
        }
      />
    ),
    renderPhonePanel: (state) => (
      <UndercoverPhonePanel state={state as UndercoverProjectorState} />
    ),
  },
  [CARD_DEALER_GAME_ID]: {
    renderHost: (channelName) => <CardDealerApp channelName={channelName} />,
    renderProjector: (channelName, initialState) => (
      <CardDealerProjector
        channelName={channelName}
        initialState={(initialState as CardProjectorState | undefined) ?? null}
      />
    ),
    renderPhonePanel: (state) => <CardDealerPhonePanel state={state as CardProjectorState} />,
  },
}

export function isRegisteredGameId(gameId: string): gameId is PartyGameId {
  return Object.prototype.hasOwnProperty.call(REGISTRY, gameId)
}

/**
 * Looks up a registered game's Host and Projector renderers, falling back to
 * the default game (Text Disassemble) for unknown IDs.
 */
export function getRegisteredGame(gameId: string): RegisteredGame {
  return isRegisteredGameId(gameId)
    ? REGISTRY[gameId]
    : REGISTRY[TEXT_DISASSEMBLE_GAME_ID]
}
