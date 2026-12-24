
import requests

from typing import Any


API_URL = "https://api.hal-x.ai/v1/systemone"
MODEL = "thx-01"
TIMEOUT = 15


class GoTogetherError(Exception):
    """Raised when the go-together decision cannot be completed."""
    pass


def find_go_together_task(
    main_task: str,
    candidate_tasks: list[str]
) -> dict[str, Any]:

    # --------------------------------------------------
    # 1. INPUT VALIDATION
    # --------------------------------------------------

    if not isinstance(main_task, str) or not main_task.strip():
        raise ValueError("Main task cannot be empty.")

    if not isinstance(candidate_tasks, list) or not candidate_tasks:
        raise ValueError("At least one candidate task is required.")

    if any(
        not isinstance(task, str) or not task.strip()
        for task in candidate_tasks
    ):
        raise ValueError("Candidate tasks cannot be empty.")

    main_task = main_task.strip()

    # Remove duplicate candidates while preserving order.
    candidate_tasks = list(dict.fromkeys(
        task.strip() for task in candidate_tasks
    ))

    # Remove the main task if accidentally included.
    candidate_tasks = [
        task for task in candidate_tasks
        if task.casefold() != main_task.casefold()
    ]

    if not candidate_tasks:
        raise ValueError("No valid candidate tasks remain.")

    # --------------------------------------------------
    # 2. CANDIDATE CRITERIA
    # --------------------------------------------------

    criteria = {
        f"candidate_{i + 1}": (
            f"Candidate task: {task}. "
            "This task can meaningfully be performed together "
            "with the main task because of a practical connection "
            "such as shared location, outing, activity, setup, "
            "context, or workflow."
        )
        for i, task in enumerate(candidate_tasks)
    }

    # Allow the model to reject all candidates.
    criteria["none"] = (
        "None of the candidate tasks has a meaningful practical "
        "reason to be combined with the main task."
    )

    # --------------------------------------------------
    # 3. DECISION CONTEXT
    # --------------------------------------------------

    state = {
        "main_task": main_task,
        "candidate_tasks": candidate_tasks,
        "decision_context": (
            "Identify whether any candidate task is naturally "
            "compatible with the main task. Consider shared "
            "locations, outings, activities, setup requirements, "
            "and workflows. Do not assume that tasks are compatible "
            "just because they can theoretically be done on the "
            "same day."
        )
    }

    question = (
        "Which candidate task is the single best go-together "
        "task for the main task? Select a candidate only when "
        "there is a meaningful practical reason to combine them. "
        "Consider whether they share an activity, location, "
        "outing, setup, context, or workflow. Do not select a "
        "task merely because it is generally convenient to do. "
        "If no candidate is meaningfully suitable, select none."
    )

    # --------------------------------------------------
    # 4. API PAYLOAD
    # --------------------------------------------------

    payload = {
        "model": MODEL,
        "state": state,
        "questions": {
            "go_together": {
                "type": "choice",
                "question": question,
                "criteria": criteria
            }
        }
    }

    # --------------------------------------------------
    # 5. API REQUEST (NO API KEY)
    # --------------------------------------------------

    try:
        response = requests.post(
            API_URL,
            json=payload,
            headers={
                "Content-Type": "application/json"
            },
            timeout=TIMEOUT
        )

        response.raise_for_status()

    except requests.Timeout as exc:
        raise GoTogetherError(
            "HAL-X API request timed out."
        ) from exc

    except requests.HTTPError as exc:
        raise GoTogetherError(
            f"HAL-X returned an HTTP error: {exc}"
        ) from exc

    except requests.RequestException as exc:
        raise GoTogetherError(
            f"HAL-X API request failed: {exc}"
        ) from exc

    # --------------------------------------------------
    # 6. RESPONSE PARSING
    # --------------------------------------------------

    try:
        result = response.json()

    except ValueError as exc:
        raise GoTogetherError(
            "HAL-X returned an invalid JSON response."
        ) from exc

    try:
        answer = result["answers"]["go_together"]

        selected_id = answer["choice"]
        probabilities = answer["probabilities"]

    except (KeyError, TypeError) as exc:
        raise GoTogetherError(
            "Unexpected response structure from HAL-X."
        ) from exc

    if not isinstance(probabilities, dict):
        raise GoTogetherError(
            "Invalid probability distribution returned by HAL-X."
        )

    if selected_id not in criteria:
        raise GoTogetherError(
            f"Unexpected candidate returned: {selected_id}"
        )

    # --------------------------------------------------
    # 7. MAP SELECTED ID TO ORIGINAL TASK
    # --------------------------------------------------

    if selected_id == "none":
        selected_task = None

    else:
        try:
            index = int(selected_id.split("_")[1]) - 1
            selected_task = candidate_tasks[index]

        except (IndexError, ValueError):
            raise GoTogetherError(
                f"Could not map selected candidate: {selected_id}"
            )

    # --------------------------------------------------
    # 8. SELECTED OPTION PROBABILITY
    # --------------------------------------------------

    selected_probability = probabilities.get(selected_id)

    if not isinstance(selected_probability, (int, float)):
        raise GoTogetherError(
            "Selected candidate probability is missing or invalid."
        )

    # --------------------------------------------------
    # 9. FINAL RESULT
    # --------------------------------------------------

    return {
        "main_task": main_task,
        "selected_task": selected_task,

        "decision": (
            "no_pairing"
            if selected_id == "none"
            else "go_together"
        ),

        "selected_probability": selected_probability,
        "probabilities": probabilities,
        "confidence": answer.get("confidence"),

        "model": result.get("model", MODEL)
    }