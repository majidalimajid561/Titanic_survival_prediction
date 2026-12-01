import logging

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from schema.user_input import Titanic
from prediction.predict import survival_prediction, Model_version

logger = logging.getLogger(__name__)
app = FastAPI(title="Titanic Survival API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://127.0.0.1:5500",
        "http://localhost:5500",
        "https://titanicsurvivalprediction-frontend.vercel.app"
        # add your live frontend URL here later (no "/" at the end)
    ],
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


@app.get("/")
def home():
    return {"message": "This is the Titanic model API"}


@app.get("/health")
def health_check():
    return {"status": "ok", "version": Model_version,
            "model_loaded": Model_version is not None}


@app.post("/predict")
def predict(user: Titanic):
    input_data = {
        "Pclass": user.pclass,
        "Sex": user.sex,
        "Age": user.age,
        "Fare": user.fare,
        "Embarked": user.embarked,
        "family_size": user.family_size,
    }
    try:
        prediction = int(survival_prediction(input_data))
    except Exception:
        logger.exception("Prediction failed")
        raise HTTPException(status_code=500, detail="Prediction failed")
    return {"prediction": prediction}




 
    