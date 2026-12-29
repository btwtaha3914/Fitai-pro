"""Local semantic router. Only curated actions can change the UI."""
from functools import lru_cache
from pathlib import Path
import logging
import re

PROMPTS = {
    "progress": ["How am I doing this week? Show my workout history and progress", "How many sessions and sets did I complete?"],
    "replace": ["Swap this movement for an alternative exercise", "What can I do instead of the bench press?"],
    "schedule": ["I missed a workout. Move my training day or adjust my schedule", "When is my next scheduled workout?"],
    "plan": ["Generate a personalized workout plan for today", "Build a training routine for me"],
    "anatomy": ["Explain the function of this muscle and its anatomy", "What do the biceps do?"],
    "form": ["How do I perform this exercise correctly step by step?", "What mistakes should I avoid when doing squats?"],
    "ideas": ["What exercises do you recommend for my chest?", "Show me some exercises with dumbbells"],
    "nutrition": ["Explain nutrition, protein, fats and carbohydrates", "What does fiber do in my diet?"],
    "meal": ["What should I eat for dinner? Suggest a balanced meal", "Give me breakfast or lunch ideas"],
    "rest": ["How should I recover and rest after training?", "I feel tired. Should I take a day off?"],
    "help": ["Hi there, what can you do?", "Hello, can you help me?"],
}


class MiniLM:
    def __init__(self):
        import numpy as np
        import onnxruntime as ort
        from tokenizers import Tokenizer
        root = Path(__file__).resolve().parents[1] / ".models"
        opts = ort.SessionOptions()
        opts.intra_op_num_threads = 2
        self.np = np
        self.model = ort.InferenceSession(str(root / "mini.onnx"), opts, providers=["CPUExecutionProvider"])
        self.tokenizer = Tokenizer.from_file(str(root / "tokenizer.json"))
        self.tokenizer.enable_truncation(max_length=128)
        self.tokenizer.enable_padding()
        self.labels = [name for name in PROMPTS for _ in PROMPTS[name]]
        self.keys = self.encode([s for examples in PROMPTS.values() for s in examples])

    def encode(self, texts):
        np = self.np
        batch = self.tokenizer.encode_batch(texts)
        mask = np.array([x.attention_mask for x in batch], dtype=np.int64)
        data = {"input_ids": np.array([x.ids for x in batch], dtype=np.int64),
                "attention_mask": mask, "token_type_ids": np.zeros_like(mask)}
        vectors = self.model.run(None, {i.name: data[i.name] for i in self.model.get_inputs()})[0]
        pooled = (vectors * mask[:, :, None]).sum(axis=1)
        return pooled / np.maximum(np.linalg.norm(pooled, axis=1, keepdims=True), 1e-8)

    def classify(self, text):
        scores = self.keys @ self.encode([text])[0]
        return self.labels[int(scores.argmax())] if scores.max() > 0.32 else "help"


@lru_cache(maxsize=1)
def provider():
    if __import__("os").getenv("VERCEL"):
        return None
    try:
        return MiniLM()
    except Exception:
        logging.exception("Local coach model unavailable. Using keyword routing.")
        return None


def route(text):
    model = provider()
    predicted = model.classify(text) if model else "help"
    # Explicit requests take precedence over a related intent.
    for name, pattern in [
        ("replace", "instead|alternative|replace|swap|substitute"),
        ("progress", "progress|history|logged|completed|stats|how many|training week"),
        ("schedule", "missed|schedule|reschedule|move my|next workout"),
        ("meal", "meals?|eat|lunch|breakfast|dinner|snacks?"),
        ("nutrition", "nutrition|protein|fiber|fibre|carbs?|carbohydrates?|macros?|fats?"),
        ("rest", "rest|recover(?:y)?|sleep|tired|fatigue"),
        ("plan", "plan|routine|build me|generate|workout for|workout plan"),
        ("form", "how (?:do i|to)|technique|form|steps?|mistakes?|demonstrate"),
        ("anatomy", "anatomy|function|what do|what does"),
        ("ideas", "ideas|recommend|exercises|suggest|train")]:
        if re.search(r"\b(?:" + pattern + r")\b", text):
            return name
    return predicted
