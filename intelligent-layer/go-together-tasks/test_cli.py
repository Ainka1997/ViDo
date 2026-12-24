from go_together_decision_model import find_go_together_task


def main():
    print("\n========== GO-TOGETHER TASK DETECTOR ==========\n")

    main_task = input("Enter the main task: ").strip()

    if not main_task:
        print("Error: Main task cannot be empty.")
        return

    print("\nEnter candidate tasks.")
    print("Type 'done' when you have finished.\n")

    candidate_tasks = []

    while True:
        task = input(f"Candidate {len(candidate_tasks) + 1}: ").strip()

        if task.lower() == "done":
            break

        if not task:
            print("Please enter a valid task.")
            continue

        candidate_tasks.append(task)

    if not candidate_tasks:
        print("\nNo candidate tasks provided.")
        return

    print("\nAnalyzing tasks...\n")

    try:
        result = find_go_together_task(main_task, candidate_tasks)

        print("\n========== RESULT ==========\n")
        print(f"Main task: {result['main_task']}")
        print(f"Selected task: {result['selected_task']}")
        print(f"Decision: {result['decision']}")
        print(f"Confidence: {result['confidence']}")

        print("\nProbabilities:")
        for candidate, probability in result["probabilities"].items():
            print(f"{candidate}: {probability}")

    except Exception as e:
        print(f"\nError: {e}")


if __name__ == "__main__":
    main()

'''
Example :
========== GO-TOGETHER TASK DETECTOR ==========

Enter the main task: zoom mtng at 9pm for new project

Enter candidate tasks.
Type 'done' when you have finished.

Candidate 1: brew n drink tea
Candidate 2: reada boook
Candidate 3: listn to podcst
Candidate 4: call mother
Candidate 5: none
Candidate 6: done

Analyzing tasks...


========== RESULT ==========

Main task: zoom mtng at 9pm for new project
Selected task: None
Decision: no_pairing
Confidence: 0.5164

Probabilities:
candidate_1: 0.0261
candidate_2: 0.053
candidate_3: 0.0382
candidate_4: 0.0219
candidate_5: 0.0853
none: 0.7755
'''