from pydantic import BaseModel, Field
from typing import Any, Optional

class ReActStep(BaseModel):
    """Represents one single Action and Observation turn in the ReAct loop."""
    step_number: int = Field(description="Step sequence number (1, 2, 3...)")
    action: str = Field(description="The name of the tool called by the agent")
    tool_input: dict[str, Any] = Field(description="The exact arguments sent to the tool")
    observation: dict[str, Any] = Field(description="The deterministic output returned by the tool")

class AgentExecutionTrace(BaseModel):
    """The complete flight-recorder trace of the agent's problem-solving journey."""
    user_query: str = Field(description="The original user request")
    steps: list[ReActStep] = Field(default_factory=list, description="Chronological list of all actions taken")
    final_answer: str = Field(description="The final synthesized response from the model")