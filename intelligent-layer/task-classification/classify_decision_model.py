
import json
import os
import urllib.error
import urllib.request

from typing import Any


API_URL = os.getenv(
    "HALX_API_URL",
    "https://api.hal-x.ai/v1/systemone",
)

REQUEST_TIMEOUT = 15


# Allowed classification values.
# These also help us validate the decision model's response.

CLASSIFICATION_OPTIONS = {
    "cognitive_load": {
        "Autopilot",
        "Light",
        "Moderate",
        "Deep",
    },
    "sensory_physical_channels": {
        "Visual",
        "Auditory",
        "Visual_&_Auditory",
        "Verbal",
        "Manual",
        "Passive/Background",
    },
    "time_interruptibility": {
        "Interruptible",
        "Chunkable",
        "Continuous",
        "Fixed-time",
    },
}


class TaskClassificationError(Exception):
    """Raised when task classification fails."""


def _build_payload(task_text: str) -> dict[str, Any]:
    """
    Construct the request payload sent to the decision model.
    """

    return {
        "state": f"new task: {task_text}",
        "questions": {
            "cognitive_load": {
                "type": "choice",
                "question": (
                    "What is the cognitive load of the given task?"
                ),
                "criteria": {
                    "Autopilot": "zero thought; muscle memory",
                    "Light": "routine decisions, familiar steps",
                    "Moderate": (
                        "active attention, standard problem-solving"
                    ),
                    "Deep": (
                        "intense focus, novel or complex thinking"
                    ),
                },
            },

            "sensory_physical_channels": {
                "type": "choice",
                "question": (
                    "Which sensory and physical channels "
                    "does the given task require?"
                ),
                "criteria": {
                    "Visual": "reading, watching, inspecting",
                    "Auditory": "listening, calls, voice notes",
                    "Visual_&_Auditory": (
                        "both visual and auditory channels required"
                    ),
                    "Verbal": "speaking, explaining, writing text",
                    "Manual": "typing, hands-on movement, fine motor",
                    "Passive/Background": (
                        "waiting, rendering, simmering"
                    ),
                },
            },

            "time_interruptibility": {
                "type": "choice",
                "question": (
                    "What is the time and interruptibility "
                    "profile of the given task?"
                ),
                "criteria": {
                    "Interruptible": (
                        "can pause/resume with zero penalty"
                    ),
                    "Chunkable": "works in 5–15 min bursts",
                    "Continuous": (
                        "requires an unbroken block"
                    ),
                    "Fixed-time": (
                        "scheduled call, live event"
                    ),
                },
            },
        },
    }


def _send_request(payload: dict[str, Any]) -> dict[str, Any]:
    """
    Send the classification request to the decision model.
    """

    request = urllib.request.Request(
        API_URL,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
        },
        method="POST",
    )

    try:
        with urllib.request.urlopen(
            request,
            timeout=REQUEST_TIMEOUT,
        ) as response:

            response_data = response.read().decode("utf-8")

            result = json.loads(response_data)

            if not isinstance(result, dict):
                raise TaskClassificationError(
                    "The decision model returned an invalid response."
                )

            return result

    except urllib.error.HTTPError as error:
        error_body = error.read().decode(
            "utf-8",
            errors="replace",
        )

        raise TaskClassificationError(
            f"Decision model API error ({error.code}): {error_body}"
        ) from error

    except urllib.error.URLError as error:
        raise TaskClassificationError(
            f"Could not connect to decision model: {error.reason}"
        ) from error

    except json.JSONDecodeError as error:
        raise TaskClassificationError(
            "The decision model returned invalid JSON."
        ) from error

    except TimeoutError as error:
        raise TaskClassificationError(
            "Decision model request timed out."
        ) from error


def _extract_classifications(
    response: dict[str, Any],
) -> dict[str, str]:
    """
    Extract and validate the three classification results.
    """

    answers = response.get("answers")

    if not isinstance(answers, dict):
        raise TaskClassificationError(
            "Response does not contain a valid 'answers' object."
        )

    classifications = {}

    for category, allowed_values in CLASSIFICATION_OPTIONS.items():

        answer = answers.get(category)

        if not isinstance(answer, dict):
            raise TaskClassificationError(
                f"Missing classification: {category}"
            )

        choice = answer.get("choice")

        if not isinstance(choice, str):
            raise TaskClassificationError(
                f"Missing choice for classification: {category}"
            )

        if choice not in allowed_values:
            raise TaskClassificationError(
                f"Unexpected value '{choice}' for {category}."
            )

        classifications[category] = choice

    return classifications


def classify_task(task_text: str) -> dict[str, Any]:
    """
    Classify a task using the decision model.

    Args:
        task_text: Description of the task entered by the user.

    Returns:
        A structured dictionary containing the task and
        its three classification results.

    Raises:
        TaskClassificationError: If classification fails.
        ValueError: If the task description is empty.
    """

    if not isinstance(task_text, str) or not task_text.strip():
        raise ValueError("Task description cannot be empty.")

    task_text = task_text.strip()

    payload = _build_payload(task_text)

    response = _send_request(payload)

    classifications = _extract_classifications(response)

    return {
        "task": task_text,
        "classification": classifications,
    }
