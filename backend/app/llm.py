import asyncio
import json
import logging
import re
from typing import Any
import httpx

from app.config import get_settings

logger = logging.getLogger("pitchpulse.llm")

ABUSE_PATTERNS = re.compile(
    r"\b(idiot|stupid|moron|trash|kill\s+yourself|kys|hate\s+you|scam|slur|fuck|shit|bitch|asshole)\b",
    re.IGNORECASE,
)


class ModerationUnavailableError(Exception):
    pass


SUPPORTED_INTENTS = (
    "top_scorer",
    "current_score",
    "wickets",
    "run_rate",
    "recent_balls",
    "last_over",
    "unsupported",
)


class LLMService:
    """Configurable LLM provider (mock | openai | gemini) with timeouts and retries."""

    def __init__(self) -> None:
        self._client = httpx.AsyncClient()

    async def close(self) -> None:
        await self._client.aclose()

    async def _call_provider(self, system_prompt: str, user_prompt: str) -> str:
        settings = get_settings()
        provider = settings.llm_provider.lower().strip()
        if provider == "mock" or not settings.llm_api_key:
            raise RuntimeError("Mock or unconfigured provider")

        last_exc: Exception | None = None
        for attempt in range(settings.llm_max_retries + 1):
            try:
                if provider == "openai":
                    resp = await self._client.post(
                        "https://api.openai.com/v1/chat/completions",
                        headers={
                            "Authorization": f"Bearer {settings.llm_api_key}",
                            "Content-Type": "application/json",
                        },
                        json={
                            "model": settings.llm_model,
                            "messages": [
                                {"role": "system", "content": system_prompt},
                                {"role": "user", "content": user_prompt},
                            ],
                            "temperature": 0.3,
                            "max_tokens": 160,
                        },
                        timeout=settings.llm_timeout_seconds,
                    )
                    resp.raise_for_status()
                    data = resp.json()
                    return data["choices"][0]["message"]["content"].strip()

                if provider == "gemini":
                    model = settings.llm_model or "gemini-2.0-flash"
                    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={settings.llm_api_key}"
                    resp = await self._client.post(
                        url,
                        json={
                            "systemInstruction": {"parts": [{"text": system_prompt}]},
                            "contents": [{"parts": [{"text": user_prompt}]}],
                            "generationConfig": {"temperature": 0.3, "maxOutputTokens": 160},
                        },
                        timeout=settings.llm_timeout_seconds,
                    )
                    resp.raise_for_status()
                    data = resp.json()
                    return data["candidates"][0]["content"]["parts"][0]["text"].strip()

                raise ValueError(f"Unsupported LLM_PROVIDER: {provider}")
            except Exception as exc:
                last_exc = exc
                if attempt < settings.llm_max_retries:
                    await asyncio.sleep(0.3 * (attempt + 1))

        raise RuntimeError(f"LLM call failed after retries: {last_exc}")

    async def generate_ball_commentary(self, ball_data: dict[str, Any]) -> str:
        settings = get_settings()
        if settings.llm_provider.lower().strip() != "mock" and settings.llm_api_key:
            try:
                system_prompt = (
                    "You are a crisp T20 cricket broadcaster. Write exactly one vivid, accurate "
                    "sentence (max 22 words) from the provided ball JSON. Never invent stats."
                )
                user_prompt = json.dumps({
                    "over": ball_data["over"],
                    "ball": ball_data["ball_in_over"],
                    "batter": ball_data["batter"],
                    "bowler": ball_data["bowler"],
                    "batter_runs": ball_data["batter_runs"],
                    "extras": ball_data["extras"],
                    "extra_type": ball_data["extra_type"],
                    "is_wicket": ball_data["is_wicket"],
                    "wicket_type": ball_data["wicket_type"],
                    "score": f"{ball_data['score']['runs']}/{ball_data['score']['wickets']} ({ball_data['score']['overs']})",
                })
                return await self._call_provider(system_prompt, user_prompt)
            except Exception as exc:
                logger.warning("Falling back to deterministic commentary: %s", exc)

        return self._mock_ball_commentary(ball_data)

    def _mock_ball_commentary(self, b: dict[str, Any]) -> str:
        batter = b["batter"]
        bowler = b["bowler"]
        score_str = f"{b['score']['runs']}/{b['score']['wickets']}"
        if b["is_wicket"]:
            w_type = b["wicket_type"] or "out"
            return f"WICKET! {bowler} strikes — {batter} is {w_type}, leaving the side at {score_str}."
        if b["extra_type"] == "wide":
            return f"Wide down the leg side by {bowler}; {b['total_runs']} added to the total ({score_str})."
        if b["extra_type"] == "noball":
            return f"No-ball from {bowler}! Free hit coming up after {b['total_runs']} runs ({score_str})."
        if b["batter_runs"] == 6:
            return f"MAXIMUM! {batter} launches {bowler} deep into the night stands for six!"
        if b["batter_runs"] == 4:
            return f"CRACKING FOUR! {batter} threads the gap off {bowler} to the boundary."
        if b["batter_runs"] == 0:
            return f"Tight line from {bowler}, {batter} defends solidly for a dot ball."
        return f"{batter} works {bowler} away for {b['batter_runs']} {'run' if b['batter_runs'] == 1 else 'runs'}; score moves to {score_str}."

    async def moderate_chat(self, text: str) -> tuple[bool, str]:
        """Returns (is_allowed, reason). Raises ModerationUnavailableError if live provider fails."""
        if ABUSE_PATTERNS.search(text):
            return False, "Message rejected by moderation for abusive language."

        settings = get_settings()
        provider = settings.llm_provider.lower().strip()
        if provider == "mock":
            return True, "ok"

        if not settings.llm_api_key:
            raise ModerationUnavailableError("Moderation provider key is not configured.")

        try:
            system_prompt = (
                "You are a strict sports chat moderator. Reply ONLY with JSON: "
                '{"allow": true} or {"allow": false, "reason": "short reason"}. '
                "Reject hate speech, slurs, harassment, threats, or spam."
            )
            raw = await self._call_provider(system_prompt, text)
            match = re.search(r"\{.*\}", raw, re.DOTALL)
            if not match:
                raise ValueError("Non-JSON moderation response")
            parsed = json.loads(match.group(0))
            allowed = bool(parsed.get("allow", True))
            reason = str(parsed.get("reason", "Message flagged by moderation."))
            return allowed, reason
        except Exception as exc:
            logger.error("Moderation provider error: %s", exc)
            raise ModerationUnavailableError("Moderation is temporarily unavailable. Please retry in a moment.") from exc

    async def classify_ask_intent(self, question: str) -> str:
        settings = get_settings()
        provider = settings.llm_provider.lower().strip()
        if provider != "mock" and settings.llm_api_key:
            try:
                system_prompt = (
                    "Classify the cricket question into exactly one intent from: "
                    "top_scorer, current_score, wickets, run_rate, recent_balls, last_over, unsupported. "
                    "Reply with ONLY the intent token."
                )
                intent = (await self._call_provider(system_prompt, question)).strip().lower()
                if intent in SUPPORTED_INTENTS:
                    return intent
            except Exception as exc:
                logger.warning("Intent classification fallback: %s", exc)

        return self._rule_based_intent(question)

    def _rule_based_intent(self, question: str) -> str:
        q = question.lower().strip()
        if any(k in q for k in ("top scorer", "leading scorer", "most runs", "highest scorer", "who is scoring", "who's the top")):
            return "top_scorer"
        if any(k in q for k in ("last over", "previous over", "what happened last")):
            return "last_over"
        if any(k in q for k in ("recent", "last few balls", "last ball", "latest ball")):
            return "recent_balls"
        if "run rate" in q or re.search(r"\brr\b", q) or "scoring rate" in q or "runs per over" in q:
            return "run_rate"
        if any(k in q for k in ("wicket", "wickets", "out", "dismissed", "fallen")):
            return "wickets"
        if any(k in q for k in ("score", "runs", "overs", "target", "batting")):
            return "current_score"
        return "unsupported"

    def build_grounded_answer(self, intent: str, facts: dict[str, Any]) -> dict[str, Any]:
        match = facts["match"]
        batting = match["batting_team"]

        if intent == "top_scorer":
            scorers = facts["top_scorers"]
            if not scorers:
                return {
                    "answer": f"No runs have been scored yet in innings {match['innings']} of this game.",
                    "intent": intent,
                    "evidence": {"seq": match["seq"], "type": "scorecard"},
                }
            if len(scorers) == 1:
                s = scorers[0]
                return {
                    "answer": f"{s['name']} is the top scorer for {batting} with {s['runs']} runs off {s['balls']} balls ({s['fours']} fours, {s['sixes']} sixes).",
                    "intent": intent,
                    "evidence": {"seq": match["seq"], "type": "scorecard"},
                }
            names = " and ".join(f"{s['name']} ({s['runs']} off {s['balls']})" for s in scorers)
            return {
                "answer": f"There is a tie for top scorer for {batting}: {names}.",
                "intent": intent,
                "evidence": {"seq": match["seq"], "type": "scorecard"},
            }

        if intent == "current_score":
            target_str = f" chasing {match['target']}" if match.get("target") else ""
            return {
                "answer": f"{batting} are {match['runs']}/{match['wickets']} after {match['overs']} overs in innings {match['innings']}{target_str}.",
                "intent": intent,
                "evidence": {"seq": match["seq"], "type": "scorecard"},
            }

        if intent == "wickets":
            wkts = facts["wickets_list"]
            if not wkts:
                return {
                    "answer": f"{batting} have lost 0 wickets so far at {match['runs']}/0 ({match['overs']} ov).",
                    "intent": intent,
                    "evidence": {"seq": match["seq"], "type": "scorecard"},
                }
            latest = wkts[-1]
            return {
                "answer": f"{batting} have lost {match['wickets']} wicket(s). Most recent: {latest['dismissed_batter']} ({latest['wicket_type']}) off {latest['bowler']} in over {latest['over']}.",
                "intent": intent,
                "evidence": {"seq": latest["seq"], "over": latest["over"], "type": "delivery"},
            }

        if intent == "run_rate":
            return {
                "answer": f"{batting}'s current run rate is {match['run_rate']:.2f} runs per over ({match['runs']} runs in {match['overs']} overs).",
                "intent": intent,
                "evidence": {"seq": match["seq"], "type": "scorecard"},
            }

        if intent == "recent_balls":
            recent = facts["recent_balls"]
            if not recent:
                return {
                    "answer": "No deliveries have been bowled yet in the current innings.",
                    "intent": intent,
                    "evidence": {"seq": match["seq"], "type": "scorecard"},
                }
            summary = ", ".join(b["factual_label"] for b in recent)
            return {
                "answer": f"Last {len(recent)} deliveries: {summary}.",
                "intent": intent,
                "evidence": {"seq": recent[-1]["seq"], "over": recent[-1]["over"], "type": "delivery"},
            }

        if intent == "last_over":
            lo = facts["last_over_balls"]
            lo_num = facts["last_over_num"]
            if not lo:
                return {
                    "answer": "No completed over yet in this innings.",
                    "intent": intent,
                    "evidence": {"seq": match["seq"], "type": "scorecard"},
                }
            total = sum(b["total_runs"] for b in lo)
            wkts = sum(1 for b in lo if b["is_wicket"])
            return {
                "answer": f"Over {lo_num} produced {total} run(s) and {wkts} wicket(s): " + ", ".join(b["factual_label"] for b in lo) + ".",
                "intent": intent,
                "evidence": {"seq": lo[-1]["seq"], "over": lo_num, "type": "over"},
            }

        return {
            "answer": "I can only answer questions from stored match data: current score, top scorer, wickets, run rate, recent balls, or the last over.",
            "intent": "unsupported",
            "evidence": None,
        }

    def build_innings_highlights(self, facts: dict[str, Any]) -> list[dict[str, Any]]:
        match = facts["match"]
        highlights: list[dict[str, Any]] = []

        scorers = facts["top_scorers"]
        if scorers:
            names = " & ".join(s["name"] for s in scorers)
            top_r = scorers[0]["runs"]
            highlights.append({
                "title": "Top Scorer",
                "detail": f"{names} led {match['batting_team']} with {top_r} runs.",
                "over": None,
                "seq": match["seq"],
            })
        else:
            highlights.append({
                "title": "Innings Total",
                "detail": f"{match['batting_team']} finished on {match['runs']}/{match['wickets']} in {match['overs']} overs.",
                "over": None,
                "seq": match["seq"],
            })

        ho = facts["highest_over"]
        if ho:
            highlights.append({
                "title": "Biggest Over",
                "detail": f"Over {ho['over']} yielded {ho['runs']} runs.",
                "over": ho["over"],
                "seq": None,
            })

        wkts = facts["wickets_list"]
        if wkts:
            key_w = wkts[-1]
            highlights.append({
                "title": "Key Wicket",
                "detail": f"{key_w['bowler']} dismissed {key_w['dismissed_batter']} ({key_w['wicket_type']}) in over {key_w['over']}.",
                "over": key_w["over"],
                "seq": key_w["seq"],
            })
        else:
            highlights.append({
                "title": "Unbroken Stand",
                "detail": f"{match['batting_team']} finished without losing a wicket ({match['runs']}/0).",
                "over": None,
                "seq": match["seq"],
            })

        return highlights[:3]


llm_service = LLMService()
