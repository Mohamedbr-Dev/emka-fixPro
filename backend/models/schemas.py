from typing import Annotated, List, Literal, Optional

from pydantic import BaseModel, StringConstraints

Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


class Problem(BaseModel):
    description: str
    machine_name: str
    machine_type: str
    language: Literal["ar", "en", "fr"] = "fr"


class ProblemForTechnician(Problem):
    operator_analysis: Optional[str] = None
    operator_recommendations: Optional[str] = None
    operator_severity: Optional[str] = None


# These double as the JSON schema the model is constrained to.
class OperatorAnalysis(BaseModel):
    analysis: Text
    recommendations: Text
    estimated_time: Text
    potential_causes: List[Text]
    severity: Literal["low", "medium", "high"]
    required_tools: List[Text]


class TechnicianAnalysis(BaseModel):
    technician_analysis: Text
    technician_solutions: Text
    technician_precautions: Text
