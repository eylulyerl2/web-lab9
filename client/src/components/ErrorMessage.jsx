// Shows an error from the API. For a 400 validation error it also lists
// the "details": one message per failing field.
function ErrorMessage({ error, prefix = '' }) {
  if (!error) return null;

  const details = error.details ?? [];

  return (
    <div className="error" role="alert">
      <p>
        {prefix}
        {error.message}
      </p>
      {details.length > 0 && (
        <ul>
          {details.map((detail, index) => (
            // The same message can appear twice (for example for two tags that are too long).
            <li key={index}>{detail}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default ErrorMessage;