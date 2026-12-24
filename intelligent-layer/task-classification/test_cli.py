from classify_decision_model import (
    classify_task,
    TaskClassificationError,
)


def main():

    task = input("Enter a task: ")

    try:
        result = classify_task(task)

        print("\nClassification result:")
        print("-" * 40)

        for category, value in result["classification"].items():
            print(f"{category}: {value}")

    except ValueError as error:
        print(f"Invalid input: {error}")

    except TaskClassificationError as error:
        print(f"Classification failed: {error}")


if __name__ == "__main__":
    main()

'''
Example:
Enter a task: atnd a zoom mtng at 9pm

Classification result:
----------------------------------------
cognitive_load: Light
sensory_physical_channels: Passive/Background
time_interruptibility: Fixed-time
'''