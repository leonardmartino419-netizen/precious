using UnityEngine;

[RequireComponent(typeof(Rigidbody))]
public class ArcadeCarController : MonoBehaviour
{
    [Header("Engine")]
    [Tooltip("Top speed in meters per second.")]
    [SerializeField] private float maxSpeed = 55f;
    [SerializeField] private float acceleration = 22f;
    [SerializeField] private float reverseMaxSpeed = 12f;
    [SerializeField] private float reverseAcceleration = 10f;
    [SerializeField] private float brakingForce = 35f;
    [Tooltip("Coast-down deceleration when no throttle is applied.")]
    [SerializeField] private float rollingResistance = 4f;
    [Tooltip("How strongly speed is pulled back toward the current maximum.")]
    [SerializeField] private float speedClampResponse = 1.5f;

    [Header("Steering")]
    [SerializeField] private float maxSteerAngle = 32f;
    [SerializeField] private float steerResponse = 12f;
    [Tooltip("Yaw degrees per second per degree of steer angle.")]
    [SerializeField] private float turnResponsiveness = 2.2f;
    [Tooltip("Fraction of steering authority lost at top speed.")]
    [SerializeField, Range(0f, 1f)] private float highSpeedSteerFalloff = 0.55f;
    [SerializeField] private float standstillSpeed = 6f;

    [Header("Drift")]
    [SerializeField] private float driftMinSpeed = 8f;
    [Tooltip("Lateral velocity lost per second while gripping. Higher = more grip.")]
    [SerializeField] private float groundGrip = 12f;
    [Tooltip("Lateral velocity lost per second while drifting. Lower = bigger slides.")]
    [SerializeField] private float driftGrip = 2.5f;
    [SerializeField] private float driftTurnBonus = 1.4f;

    [Header("Nitro")]
    [SerializeField] private float nitroCapacity = 100f;
    [SerializeField] private float nitroDrainPerSecond = 35f;
    [SerializeField] private float nitroRegenPerSecond = 10f;
    [Tooltip("Nitro refilled per second while drifting, to reward style.")]
    [SerializeField] private float nitroRegenWhileDrifting = 25f;
    [SerializeField] private float nitroMaxSpeedBonus = 25f;
    [SerializeField] private float nitroAccelerationBonus = 30f;

    [Header("Air Control")]
    [SerializeField] private float airSpinTorque = 140f;
    [SerializeField] private float airFlipTorque = 100f;
    [SerializeField] private float groundCheckHeight = 0.6f;
    [SerializeField] private float groundCheckDistance = 0.8f;
    [SerializeField] private LayerMask groundMask = ~0;

    [Header("Camera FX")]
    [SerializeField] private Camera followCamera;
    [SerializeField] private float baseFov = 60f;
    [SerializeField] private float nitroFovBonus = 12f;
    [SerializeField] private float speedFovBonus = 8f;
    [SerializeField] private float fovLerpSpeed = 4f;

    public bool NitroHeld { get; set; }
    public bool HandbrakeHeld { get; set; }
    public float NitroNormalized => nitro / nitroCapacity;
    public bool IsDrifting => isDrifting;
    public bool IsBoosting => isBoosting;
    public float ForwardSpeed => forwardSpeed;

    private Rigidbody rb;
    private float throttleInput;
    private float steerInput;
    private float steerAngle;
    private float nitro;
    private float forwardSpeed;
    private bool grounded;
    private bool isDrifting;
    private bool isBoosting;
    private bool nitroKeyHeld;
    private bool handbrakeKeyHeld;

    private void Awake()
    {
        rb = GetComponent<Rigidbody>();
        nitro = nitroCapacity;
    }

    private void Update()
    {
        throttleInput = Input.GetAxis("Vertical");
        steerInput = Input.GetAxis("Horizontal");
        nitroKeyHeld = Input.GetKey(KeyCode.LeftShift);
        handbrakeKeyHeld = Input.GetKey(KeyCode.Space);
        UpdateCameraFov();
    }

    private void FixedUpdate()
    {
        grounded = CheckGrounded();
        forwardSpeed = Vector3.Dot(rb.velocity, transform.forward);
        isBoosting = (NitroHeld || nitroKeyHeld) && nitro > 0f && throttleInput > 0f;

        UpdateDriftState();
        ApplyEngine();
        ApplySteering();
        ApplyGrip();
        ApplySpeedLimit();
        ApplyAirControl();
        UpdateNitro();
    }

    private void UpdateDriftState()
    {
        isDrifting = grounded
            && Mathf.Abs(forwardSpeed) > driftMinSpeed
            && Mathf.Abs(steerInput) > 0.2f
            && (throttleInput < -0.1f || HandbrakeHeld || handbrakeKeyHeld);
    }

    private void ApplyEngine()
    {
        float currentMaxSpeed = maxSpeed + (isBoosting ? nitroMaxSpeedBonus : 0f);

        if (throttleInput > 0f)
        {
            if (forwardSpeed < currentMaxSpeed)
            {
                float accel = acceleration + (isBoosting ? nitroAccelerationBonus : 0f);
                rb.AddForce(transform.forward * (throttleInput * accel), ForceMode.Acceleration);
            }
        }
        else if (throttleInput < 0f)
        {
            if (forwardSpeed > 0.5f)
            {
                rb.AddForce(-transform.forward * (brakingForce * -throttleInput), ForceMode.Acceleration);
            }
            else if (forwardSpeed > -reverseMaxSpeed)
            {
                rb.AddForce(transform.forward * (throttleInput * reverseAcceleration), ForceMode.Acceleration);
            }
        }
        else if (grounded && rb.velocity.sqrMagnitude > 0.01f)
        {
            rb.AddForce(-rb.velocity.normalized * rollingResistance, ForceMode.Acceleration);
        }
    }

    private void ApplySteering()
    {
        steerAngle = Mathf.Lerp(steerAngle, steerInput * maxSteerAngle, 1f - Mathf.Exp(-steerResponse * Time.fixedDeltaTime));
        if (!grounded)
        {
            return;
        }

        float speedFactor = Mathf.Clamp01(Mathf.Abs(forwardSpeed) / standstillSpeed);
        float highSpeedFactor = Mathf.Lerp(1f, 1f - highSpeedSteerFalloff, Mathf.Clamp01(Mathf.Abs(forwardSpeed) / maxSpeed));
        float driftFactor = isDrifting ? driftTurnBonus : 1f;
        float direction = forwardSpeed < -0.5f ? -1f : 1f;
        float yawRate = steerAngle * turnResponsiveness * speedFactor * highSpeedFactor * driftFactor * direction;
        rb.MoveRotation(rb.rotation * Quaternion.Euler(0f, yawRate * Time.fixedDeltaTime, 0f));
    }

    private void ApplyGrip()
    {
        if (!grounded)
        {
            return;
        }

        float grip = isDrifting ? driftGrip : groundGrip;
        Vector3 lateralVelocity = rb.velocity - transform.forward * forwardSpeed;
        lateralVelocity *= Mathf.Clamp01(1f - grip * Time.fixedDeltaTime);
        rb.velocity = transform.forward * forwardSpeed + lateralVelocity;
    }

    private void ApplySpeedLimit()
    {
        float currentMaxSpeed = maxSpeed + (isBoosting ? nitroMaxSpeedBonus : 0f);
        if (forwardSpeed > currentMaxSpeed)
        {
            rb.AddForce(-transform.forward * ((forwardSpeed - currentMaxSpeed) * speedClampResponse), ForceMode.Acceleration);
        }
    }

    private void ApplyAirControl()
    {
        if (grounded)
        {
            return;
        }

        float spin = steerInput * airSpinTorque;
        float flip = throttleInput * airFlipTorque;
        if (Mathf.Abs(spin) > 0.01f || Mathf.Abs(flip) > 0.01f)
        {
            rb.AddTorque(transform.up * spin + transform.right * flip, ForceMode.Acceleration);
        }
    }

    private void UpdateNitro()
    {
        if (isBoosting)
        {
            nitro = Mathf.Max(0f, nitro - nitroDrainPerSecond * Time.fixedDeltaTime);
        }
        else
        {
            float regen = isDrifting ? nitroRegenWhileDrifting : nitroRegenPerSecond;
            nitro = Mathf.Min(nitroCapacity, nitro + regen * Time.fixedDeltaTime);
        }
    }

    private bool CheckGrounded()
    {
        Vector3 origin = transform.position + Vector3.up * groundCheckHeight;
        return Physics.Raycast(origin, Vector3.down, groundCheckHeight + groundCheckDistance, groundMask, QueryTriggerInteraction.Ignore);
    }

    private void UpdateCameraFov()
    {
        if (followCamera == null)
        {
            return;
        }

        float speedFov = speedFovBonus * Mathf.Clamp01(Mathf.Abs(forwardSpeed) / maxSpeed);
        float targetFov = baseFov + speedFov + (isBoosting ? nitroFovBonus : 0f);
        followCamera.fieldOfView = Mathf.Lerp(followCamera.fieldOfView, targetFov, 1f - Mathf.Exp(-fovLerpSpeed * Time.deltaTime));
    }
}
