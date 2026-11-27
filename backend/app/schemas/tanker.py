from pydantic import BaseModel, ConfigDict, Field


class TankerIn(BaseModel):
    tanker_id: str = Field(pattern=r"^TNK-\d{3,}$")
    farm_id: str = Field(pattern=r"^FARM-\d{2}$")
    plate_no: str = Field(min_length=1, max_length=20)


class TankerPatch(BaseModel):
    farm_id: str | None = Field(default=None, pattern=r"^FARM-\d{2}$")
    plate_no: str | None = Field(default=None, min_length=1, max_length=20)


class TankerOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    tanker_id: str
    farm_id: str
    plate_no: str
