module.exports = ({ env }) => {
  const cloudinaryConfigured =
    env("CLOUDINARY_NAME") && env("CLOUDINARY_KEY") && env("CLOUDINARY_SECRET");
  const folder = env("CLOUDINARY_FOLDER", "ruby-store");

  return {
    upload: {
      config: {
        // Cloudinary when credentials are present, local disk otherwise (local development only:
        // hosted platforms usually have ephemeral disks, so always set Cloudinary in production).
        ...(cloudinaryConfigured
          ? {
              provider: "cloudinary",
              providerOptions: {
                cloud_name: env("CLOUDINARY_NAME"),
                api_key: env("CLOUDINARY_KEY"),
                api_secret: env("CLOUDINARY_SECRET"),
              },
              actionOptions: {
                upload: { folder },
                uploadStream: { folder },
                delete: {},
              },
            }
          : {}),
        sizeLimit: 20 * 1024 * 1024,
      },
    },
    "users-permissions": {
      config: {
        jwtSecret: env("JWT_SECRET"),
        jwt: { expiresIn: "7d" },
      },
    },
  };
};
